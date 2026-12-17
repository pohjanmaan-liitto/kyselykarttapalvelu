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


def deactivate_questionnaire():
    questionnaire_id = os.environ.get("QUESTIONNAIRE_ID", "")
    validate_id(questionnaire_id)
    registry = read_registry()
    if questionnaire_id not in registry:
        fail(f"Questionnaire {questionnaire_id} is not present in the registry.")

    templates = load_templates()
    validate_registry_matches_templates(registry, templates)
    if registry[questionnaire_id]["active"]:
        registry[questionnaire_id]["active"] = False
        api_request(
            "PATCH",
            variable_path(),
            {
                "name": REGISTRY_VARIABLE,
                "value": json.dumps(registry, ensure_ascii=False, separators=(",", ":")),
            },
        )
        print(f"Deactivated questionnaire {questionnaire_id} in {REGISTRY_VARIABLE}.")
    else:
        print(f"Questionnaire {questionnaire_id} is already inactive.")
    env_file = os.environ.get("GITHUB_ENV")
    if not env_file:
        fail("GITHUB_ENV must be set so following workflow steps use the updated registry.")
    with open(env_file, "a", encoding="utf-8") as environment:
        environment.write(
            f"{REGISTRY_VARIABLE}="
            f"{json.dumps(registry, ensure_ascii=False, separators=(',', ':'))}\n"
        )
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        title = templates[questionnaire_id]["appTitle"]
        with open(summary_path, "a", encoding="utf-8") as summary:
            summary.write(
                f"## Suljettu kysely\n\n"
                f"- Kysely: {title} (`{questionnaire_id}`)\n\n"
            )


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
    subparsers.add_parser("deactivate")
    subparsers.add_parser("summary")
    args = parser.parse_args()

    if args.command == "build":
        build_site(args.output)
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
