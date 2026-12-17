import argparse
import json
import os
import re
import shutil
import sys
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
REGISTRY_VARIABLE = "QUESTIONNAIRE_REGISTRY_JSON"
ID_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
SITE_ROOT_ITEMS = ("index.html", "src")


def fail(message):
    raise RuntimeError(message)


def api_request(method, path, payload=None):
    token = os.environ.get("GITHUB_TOKEN")
    repository = os.environ.get("GITHUB_REPOSITORY")
    api_url = os.environ.get("GITHUB_API_URL", "https://api.github.com").rstrip("/")
    if not token or not repository:
        fail("GITHUB_TOKEN and GITHUB_REPOSITORY must be set.")

    data = None if payload is None else json.dumps(payload).encode("utf-8")
    request = Request(
        f"{api_url}/repos/{repository}{path}",
        data=data,
        method=method,
        headers={
            "Accept": "application/vnd.github+json",
            "Authorization": f"Bearer {token}",
            "X-GitHub-Api-Version": "2022-11-28",
            **({"Content-Type": "application/json"} if data is not None else {}),
        },
    )
    try:
        with urlopen(request, timeout=30) as response:
            body = response.read()
    except HTTPError as error:
        detail = error.read().decode("utf-8", errors="replace")
        if error.code == 404:
            fail(
                f"Repository variable {REGISTRY_VARIABLE} was not found or is not "
                "accessible to this workflow token. Check Settings > Secrets and "
                "variables > Actions > Variables and the workflow permissions."
            )
        fail(f"GitHub API request failed ({error.code}): {detail}")
    except URLError as error:
        fail(f"Could not reach the GitHub API: {error.reason}")
    return json.loads(body) if body else None


def variable_path():
    return f"/actions/variables/{REGISTRY_VARIABLE}"


def read_registry():
    registry_value = os.environ.get(REGISTRY_VARIABLE)
    if not registry_value:
        fail(
            f"{REGISTRY_VARIABLE} is empty or unavailable in the workflow environment. "
            "Check the repository variable name and scope."
        )
    try:
        registry = json.loads(registry_value)
    except (TypeError, json.JSONDecodeError) as error:
        fail(f"{REGISTRY_VARIABLE} must contain a valid JSON object: {error}")
    return validate_registry(registry)


def validate_id(questionnaire_id):
    if not isinstance(questionnaire_id, str) or not ID_PATTERN.fullmatch(questionnaire_id):
        fail("Questionnaire IDs must use lowercase letters, numbers, and single hyphens.")


def parse_questionnaire_ids():
    raw_ids = os.environ.get("QUESTIONNAIRE_IDS", "")
    if not raw_ids.strip():
        fail("Enter at least one questionnaire ID, separated by semicolons.")
    questionnaire_ids = [value.strip() for value in raw_ids.split(";")]
    if any(not value for value in questionnaire_ids):
        fail("Questionnaire ID lists must not contain empty entries.")
    for questionnaire_id in questionnaire_ids:
        validate_id(questionnaire_id)
    if len(set(questionnaire_ids)) != len(questionnaire_ids):
        fail("Questionnaire ID lists must not contain duplicates.")
    return questionnaire_ids


def validate_layer_url(value, questionnaire_id):
    parsed = urlparse(value) if isinstance(value, str) else None
    if (parsed is None or parsed.scheme != "https" or not parsed.hostname or
            parsed.username or parsed.password or parsed.query or parsed.fragment):
        fail(
            f"{questionnaire_id}: featureLayerUrl must be an HTTPS URL without "
            "credentials, query parameters, or fragments."
        )


def validate_registry(registry):
    if not isinstance(registry, dict) or not registry:
        fail(f"{REGISTRY_VARIABLE} must be a non-empty JSON object keyed by questionnaire ID.")
    for questionnaire_id, entry in registry.items():
        validate_id(questionnaire_id)
        if not isinstance(entry, dict):
            fail(f"{questionnaire_id}: registry entry must be an object.")
        if not isinstance(entry.get("active"), bool):
            fail(f"{questionnaire_id}: active must be true or false.")
        validate_layer_url(entry.get("featureLayerUrl"), questionnaire_id)
    return registry


def load_templates(root=None):
    root = ROOT if root is None else Path(root)
    questionnaire_dir = root / "questionnaires"
    templates = {}
    for path in sorted(questionnaire_dir.glob("*.json")):
        if path.name.endswith(".local.json"):
            continue
        try:
            config = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as error:
            fail(f"Could not read questionnaire template {path.name}: {error}")
        questionnaire_id = config.get("id") if isinstance(config, dict) else None
        validate_id(questionnaire_id)
        if path.stem != questionnaire_id:
            fail(f"{path.name}: filename must match its top-level id ({questionnaire_id}).")
        if questionnaire_id in templates:
            fail(f"Duplicate questionnaire template ID: {questionnaire_id}.")
        templates[questionnaire_id] = config
    if not templates:
        fail("No questionnaire JSON templates were found in questionnaires/.")
    return templates


def validate_registry_matches_templates(registry, templates):
    missing = sorted(set(templates) - set(registry))
    unknown = sorted(set(registry) - set(templates))
    if missing or unknown:
        details = []
        if missing:
            details.append("Missing registry entries: " + ", ".join(missing))
        if unknown:
            details.append("Registry entries without templates: " + ", ".join(unknown))
        fail(" ".join(details))


def build_site(output_dir):
    registry = read_registry()
    templates = load_templates()
    validate_registry_matches_templates(registry, templates)
    output_dir = Path(output_dir).resolve()
    if output_dir.exists():
        fail(f"Build output already exists: {output_dir}")
    output_dir.mkdir(parents=True)

    for item in SITE_ROOT_ITEMS:
        source = ROOT / item
        if not source.exists():
            fail(f"Required site file or directory is missing: {item}")
        destination = output_dir / item
        if source.is_dir():
            shutil.copytree(source, destination)
        else:
            shutil.copy2(source, destination)

    output_questionnaires = output_dir / "questionnaires"
    output_questionnaires.mkdir()
    for questionnaire_id, config in templates.items():
        config["active"] = registry[questionnaire_id]["active"]
        config["featureLayerUrl"] = registry[questionnaire_id]["featureLayerUrl"]
        target = output_questionnaires / f"{questionnaire_id}.json"
        target.write_text(
            json.dumps(config, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
    print(f"Built {len(templates)} questionnaire(s) into {output_dir}.")


def persist_registry(registry, previous_active_states):
    env_file = os.environ.get("GITHUB_ENV")
    if not env_file:
        fail("GITHUB_ENV must be set so following workflow steps use the updated registry.")

    updated_value = json.dumps(registry, ensure_ascii=False, separators=(",", ":"))
    changed = any(
        entry["active"] != previous_active_states[questionnaire_id]
        for questionnaire_id, entry in registry.items()
    )
    if changed:
        api_request(
            "PATCH",
            variable_path(),
            {"name": REGISTRY_VARIABLE, "value": updated_value},
        )
        print(f"Updated {REGISTRY_VARIABLE}.")
    else:
        print(f"No active states changed in {REGISTRY_VARIABLE}.")

    with open(env_file, "a", encoding="utf-8") as environment:
        environment.write(f"{REGISTRY_VARIABLE}={updated_value}\n")


def write_status_summary(heading, questionnaire_ids, templates):
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if not summary_path:
        return
    with open(summary_path, "a", encoding="utf-8") as summary:
        summary.write(f"## {heading}\n\n")
        for questionnaire_id in questionnaire_ids:
            title = templates[questionnaire_id]["appTitle"]
            summary.write(f"- {title} (`{questionnaire_id}`)\n")
        summary.write("\n")


def write_publish_deactivation_summary(questionnaire_ids, templates):
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if not summary_path:
        return
    with open(summary_path, "a", encoding="utf-8") as summary:
        summary.write("## Julkaisussa passiiviseksi asetetut kyselyt\n\n")
        if not questionnaire_ids:
            summary.write(
                "Yhtään aiemmin aktiivista kyselyä ei asetettu passiiviseksi tässä ajossa.\n\n"
            )
            return
        for questionnaire_id in questionnaire_ids:
            title = templates[questionnaire_id]["appTitle"]
            summary.write(f"- {title} (`{questionnaire_id}`)\n")
        summary.write(
            "\nMuista poistaa näihin kyselyihin liitettyjen ArcGIS Online "
            "-karttatasojen muokkausoikeudet (lisäys, päivitys ja poisto), "
            "jotta tasot aineistoineen voidaan tarvittaessa arkistoida. "
            "Työnkulku ei poista oikeuksia automaattisesti.\n\n"
        )


def publish_questionnaires():
    questionnaire_ids = parse_questionnaire_ids()
    registry = read_registry()
    templates = load_templates()
    validate_registry_matches_templates(registry, templates)
    unknown_ids = sorted(set(questionnaire_ids) - set(registry))
    if unknown_ids:
        fail("Unknown questionnaire ID(s): " + ", ".join(unknown_ids))

    previous_active_states = {
        questionnaire_id: entry["active"]
        for questionnaire_id, entry in registry.items()
    }
    active_ids = set(questionnaire_ids)
    for questionnaire_id, entry in registry.items():
        entry["active"] = questionnaire_id in active_ids
    deactivated_ids = [
        questionnaire_id
        for questionnaire_id, entry in registry.items()
        if previous_active_states[questionnaire_id] and not entry["active"]
    ]

    persist_registry(registry, previous_active_states)
    write_status_summary("Aktiiviseksi asetetut kyselyt", questionnaire_ids, templates)
    write_publish_deactivation_summary(deactivated_ids, templates)


def deactivate_questionnaire():
    questionnaire_ids = parse_questionnaire_ids()
    registry = read_registry()
    templates = load_templates()
    validate_registry_matches_templates(registry, templates)
    unknown_ids = sorted(set(questionnaire_ids) - set(registry))
    if unknown_ids:
        fail("Unknown questionnaire ID(s): " + ", ".join(unknown_ids))

    previous_active_states = {
        questionnaire_id: entry["active"]
        for questionnaire_id, entry in registry.items()
    }
    for questionnaire_id in questionnaire_ids:
        registry[questionnaire_id]["active"] = False

    persist_registry(registry, previous_active_states)
    write_status_summary("Deaktivoidut kyselyt", questionnaire_ids, templates)


def write_summary():
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    pages_url = os.environ.get("PAGES_URL", "").rstrip("/")
    if not summary_path or not pages_url:
        fail("GITHUB_STEP_SUMMARY and PAGES_URL must be set to create the deployment summary.")

    registry = read_registry()
    templates = load_templates()
    validate_registry_matches_templates(registry, templates)
    active = [
        (questionnaire_id, templates[questionnaire_id]["appTitle"])
        for questionnaire_id, entry in registry.items()
        if entry["active"]
    ]
    lines = ["## Aktiivisten kyselyiden linkit", ""]
    if active:
        for questionnaire_id, title in sorted(active):
            lines.append(f"- [{title}]({pages_url}/?id={questionnaire_id}) (`{questionnaire_id}`)")
    else:
        lines.append("Aktiivisia kyselyitä ei ole.")
    with open(summary_path, "a", encoding="utf-8") as summary:
        summary.write("\n".join(lines) + "\n")


def main():
    parser = argparse.ArgumentParser(description="Manage published questionnaire configuration.")
    subparsers = parser.add_subparsers(dest="command", required=True)
    build_parser = subparsers.add_parser("build")
    build_parser.add_argument("--output", required=True)
    subparsers.add_parser("publish")
    subparsers.add_parser("deactivate")
    subparsers.add_parser("summary")
    args = parser.parse_args()

    if args.command == "build":
        build_site(args.output)
    elif args.command == "publish":
        publish_questionnaires()
    elif args.command == "deactivate":
        deactivate_questionnaire()
    elif args.command == "summary":
        write_summary()


if __name__ == "__main__":
    try:
        main()
    except RuntimeError as error:
        print(f"Error: {error}", file=sys.stderr)
        sys.exit(1)
