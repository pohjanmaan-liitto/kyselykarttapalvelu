import { localeText, questionnaireTranslations } from "./translations.js?v=7";

const statusElement = document.querySelector("#app-status");
const createFeatureButton = document.querySelector("#create-feature-button");
const viewFeaturesButton = document.querySelector("#view-features-button");
const digitizingHelpButton = document.querySelector("#digitizing-help-button");
const digitizingSettingsButton = document.querySelector("#digitizing-settings-button");
const geometryEditHelpButton = document.querySelector("#geometry-edit-help-button");
const respondentStepButton = document.querySelector("#respondent-step-button");
const respondentStep = document.querySelector("#respondent-step");
const featuresStep = document.querySelector("#features-step");
const networkStatusStep = document.querySelector("#network-status-step");
const networkStatusStepButton = document.querySelector("#network-status-step-button");
const networkStatusStepNumber = document.querySelector("#network-status-step-number");
const networkStatusStepLabel = document.querySelector("#network-status-step-label");
const submissionStep = document.querySelector("#submission-step");
const submissionStepNumber = document.querySelector("#submission-step-number");
const submissionStepNote = document.querySelector("#submission-step-note");
const submitResponseButton = document.querySelector("#submit-response-button");
const cancelDrawingButton = document.querySelector("#cancel-drawing-button");
const geometryEditActions = document.querySelector("#geometry-edit-actions");
const saveGeometryEditButton = document.querySelector("#save-geometry-edit-button");
const cancelGeometryEditButton = document.querySelector("#cancel-geometry-edit-button");
const respondentDialog = document.querySelector("#respondent-dialog");
const respondentForm = document.querySelector("#respondent-form");
const respondentSubmitButton = document.querySelector("#respondent-submit");
const respondentIntro = document.querySelector("#respondent-intro");
const respondentFields = document.querySelector("#respondent-fields");
const featureDialog = document.querySelector("#feature-dialog");
const featureForm = document.querySelector("#feature-form");
const featureFields = document.querySelector("#feature-fields");
const saveFeatureButton = document.querySelector("#save-feature-button");
const networkStatusDialog = document.querySelector("#network-status-dialog");
const networkStatusForm = document.querySelector("#network-status-form");
const networkStatusIntro = document.querySelector("#network-status-intro");
const networkStatusFields = document.querySelector("#network-status-fields");
const saveNetworkStatusButton = document.querySelector("#save-network-status-button");
const featuresTableDialog = document.querySelector("#features-table-dialog");
const featuresTableBody = document.querySelector("#features-table-body");
const featuresTableCount = document.querySelector("#features-table-count");
const featuresTableHeaderRow = document.querySelector("#features-table-header-row");
const digitizingHelpDialog = document.querySelector("#digitizing-help-dialog");
const digitizingSettingsDialog = document.querySelector("#digitizing-settings-dialog");
const snappingEnabledCheckbox = document.querySelector("#snapping-enabled");
const snappingEnabledLabel = document.querySelector("#snapping-enabled-label");
const snappingSourceOptions = document.querySelector("#snapping-source-options");
const snappingSourceList = document.querySelector(".snapping-source-list");
const geometryEditHelpDialog = document.querySelector("#geometry-edit-help-dialog");
const thankYouDialog = document.querySelector("#thank-you-dialog");
const mapLayerPanel = document.querySelector(".map-layer-panel");
const mapLayerOptions = document.querySelector("#map-layer-options");
const languageSwitcher = document.querySelector("#language-switcher");
const appHeader = document.querySelector(".app-header");

const appState = {
  respondent: null,
  networkOverview: null,
  responseId: null,
  features: [],
  submissionInProgress: false,
  submissionComplete: false
};

const snappingSettings = {
  enabled: false,
  responseLayerEnabled: false,
  distance: 5
};

let view;
let graphicsLayer;
let sketchViewModel;
let activeDraft;
let geodeticAreaOperator;
let geodeticLengthOperator;
let simplifyOperator;
let FeatureLayer;
let Graphic;
let featureLayerUrl;
let activeGeometryEdit;
let config;
let baseConfig;
let currentLanguage = "fi";
let backgroundLayerStates = [];
let activeStatus = { key: "loadingMap", values: {}, isError: false };

function text(key, values = {}) {
  const template = localeText[currentLanguage][key];
  if (typeof template !== "string") {
    throw new Error(`Käyttöliittymästä puuttuu käännös: ${currentLanguage}.${key}`);
  }
  return template.replace(/\{(\w+)\}/g, (match, name) => {
    if (!Object.prototype.hasOwnProperty.call(values, name)) {
      throw new Error(`Käännöksen "${currentLanguage}.${key}" arvo "${name}" puuttuu.`);
    }
    return String(values[name]);
  });
}

function renderActiveStatus() {
  statusElement.textContent = activeStatus.key
    ? text(activeStatus.key, activeStatus.values)
    : activeStatus.message;
  statusElement.classList.toggle("app-status--error", activeStatus.isError);
}

function setTranslatedStatus(key, values = {}, isError = false) {
  activeStatus = { key, values, isError };
  renderActiveStatus();
}

function setStatus(message, isError = false) {
  activeStatus = { message, isError };
  renderActiveStatus();
}

function mergeLocalizedValues(base, override) {
  if (Array.isArray(override)) {
    return override.map((value, index) =>
      mergeLocalizedValues(Array.isArray(base) ? base[index] : undefined, value)
    );
  }
  if (override && typeof override === "object") {
    const result = base && typeof base === "object" && !Array.isArray(base)
      ? { ...base }
      : {};
    Object.entries(override).forEach(([key, value]) => {
      result[key] = mergeLocalizedValues(result[key], value);
    });
    return result;
  }
  return override === undefined ? base : override;
}

function applyStaticTranslations() {
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    element.textContent = text(element.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
    element.setAttribute("aria-label", text(element.dataset.i18nAriaLabel));
  });
  document.querySelectorAll("[data-i18n-content]").forEach((element) => {
    element.setAttribute("content", text(element.dataset.i18nContent));
  });
}

function getFormValues(form) {
  return Object.fromEntries(
    [...form.querySelectorAll("[data-field-name]")].map((input) => [
      input.dataset.fieldName,
      input.value
    ])
  );
}

function restoreFormValues(form, values) {
  form.querySelectorAll("[data-field-name]").forEach((input) => {
    if (Object.prototype.hasOwnProperty.call(values, input.dataset.fieldName)) {
      input.value = values[input.dataset.fieldName];
    }
  });
}

function setLanguage(language) {
  if (!Object.prototype.hasOwnProperty.call(localeText, language)) {
    throw new Error(`Kieltä "${language}" ei tueta.`);
  }
  const previousLanguage = currentLanguage;
  const previousSubmitText = submitResponseButton.textContent;
  const respondentValues = getFormValues(respondentForm);
  const featureValues = getFormValues(featureForm);
  const networkStatusValues = getFormValues(networkStatusForm);
  const activeEditor = featuresTableBody.querySelector(".editable-cell-editor");
  const activeEditorState = activeEditor
    ? {
        featureId: activeEditor.closest("td").dataset.featureId,
        fieldName: activeEditor.closest("td").dataset.field,
        value: activeEditor.value
      }
    : null;

  currentLanguage = language;
  document.documentElement.lang = language;
  languageSwitcher.querySelectorAll("[data-language]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.language === language));
  });
  applyStaticTranslations();
  renderActiveStatus();

  if (!baseConfig) {
    return;
  }
  if (language === "sv" &&
      !Object.prototype.hasOwnProperty.call(questionnaireTranslations.sv, baseConfig.id)) {
    throw new Error(`Ruotsinkielistä kyselyä "${baseConfig.id}" ei ole määritetty.`);
  }

  const override = questionnaireTranslations[language]?.[baseConfig.id] ?? {};
  config = mergeLocalizedValues(baseConfig, override);
  document.querySelector("#app-title").textContent = config.appTitle;
  document.title = config.appTitle;
  if (graphicsLayer) {
    graphicsLayer.title = text("responseFeaturesLayer");
  }
  configureQuestionnaireUi();
  restoreFormValues(respondentForm, respondentValues);
  restoreFormValues(featureForm, featureValues);
  restoreFormValues(networkStatusForm, networkStatusValues);
  updateRespondentSubmitState();
  updateFeatureSubmitState();
  updateNetworkStatusSubmitState();
  updateBackgroundLayerLanguage();
  renderFeaturesTable();

  if (activeEditorState) {
    const editButton = [...featuresTableBody.querySelectorAll('button[data-action="edit-field"]')]
      .find((button) =>
        button.dataset.featureId === activeEditorState.featureId &&
        button.dataset.field === activeEditorState.fieldName
      );
    if (editButton) {
      startFieldEditing(editButton);
      const editor = featuresTableBody.querySelector(".editable-cell-editor");
      if (editor) {
        editor.value = activeEditorState.value;
      }
    }
  }

  if (respondentDialog.open) {
    const isEditing = appState.respondent !== null;
    respondentIntro.textContent = isEditing
      ? config.questionnaire.respondent.editingDescription
      : config.questionnaire.respondent.description;
    respondentSubmitButton.textContent = isEditing
      ? config.questionnaire.buttons.saveRespondentEdit
      : config.questionnaire.buttons.saveRespondent;
  }
  if (networkStatusDialog.open && config.questionnaire.networkOverview) {
    networkStatusIntro.textContent = config.questionnaire.networkOverview.description;
    saveNetworkStatusButton.textContent = appState.networkOverview
      ? config.questionnaire.buttons.saveNetworkStatusEdit
      : config.questionnaire.buttons.saveNetworkStatus;
  }
  if (submissionStep.classList.contains("workflow-step-item--pending")) {
    submissionStepNote.textContent = appState.features.length === 0
      ? text("locked")
      : config.questionnaire.networkOverview && !appState.networkOverview
        ? text("networkOverviewRequired")
        : text("locked");
  } else if (appState.submissionComplete) {
    submissionStepNote.textContent = text("ready");
  } else {
    submissionStepNote.textContent = text("featuresReadyForSubmission", {
      count: formatFeatureCount(appState.features.length)
    });
  }
  if (appState.submissionInProgress) {
    submitResponseButton.textContent = text("sending");
  } else if (localeText[previousLanguage].retrySubmission === previousSubmitText) {
    submitResponseButton.textContent = text("retrySubmission");
  }
}

async function loadQuestionnaireConfig() {
  const questionnaireIds = new URLSearchParams(window.location.search).getAll("id");
  if (questionnaireIds.length !== 1 || !questionnaireIds[0]) {
    throw new Error("Kyselytunniste puuttuu. Valitse kysely URL-parametrilla, esimerkiksi ?id=demo-kysely.");
  }
  const questionnaireId = questionnaireIds[0];
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(questionnaireId)) {
    throw new Error("Kyselytunniste on virheellinen. Käytä pieniä kirjaimia, numeroita ja väliviivoja.");
  }

  if (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname)) {
    const localConfigUrl = new URL(`../questionnaires/${questionnaireId}.local.json`, import.meta.url);
    const localConfigResponse = await fetch(localConfigUrl, { cache: "no-store" });
    if (localConfigResponse.ok) {
      return validateQuestionnaireId(await localConfigResponse.json(), questionnaireId);
    }
    if (localConfigResponse.status !== 404) {
      throw new Error(`Paikallisen kyselyasetuksen lataus epäonnistui (${localConfigResponse.status}).`);
    }
  }

  const configUrl = new URL(`../questionnaires/${questionnaireId}.json`, import.meta.url);
  const configResponse = await fetch(configUrl, { cache: "no-store" });
  if (configResponse.status === 404) {
    throw new Error(`Kyselyä "${questionnaireId}" ei löydy.`);
  }
  if (!configResponse.ok) {
    throw new Error(`Kyselyn asetuksen lataus epäonnistui (${configResponse.status}).`);
  }
  return validateQuestionnaireId(await configResponse.json(), questionnaireId);
}

function validateQuestionnaireId(config, questionnaireId) {
  if (config?.id !== questionnaireId) {
    throw new Error(`Kyselyn asetustiedoston tunniste ei vastaa URL-osoitteen tunnistetta "${questionnaireId}".`);
  }
  return config;
}

async function startApp() {
  baseConfig = await loadQuestionnaireConfig();
  validateConfig(baseConfig);
  languageSwitcher.hidden = baseConfig.id !== "demo-kysely";
  appHeader.classList.toggle("app-header--language-disabled", languageSwitcher.hidden);
  setLanguage(currentLanguage);
  if (!config.active) {
    document.querySelector(".workflow").hidden = true;
    document.querySelector(".map-container").hidden = true;
    setTranslatedStatus("questionnaireClosed");
    return;
  }

  const [
    Map,
    MapView,
    GraphicsLayer,
    GeoJSONLayer,
    TileLayer,
    SketchViewModel,
    SimplifyOperator,
    GeodeticAreaOperator,
    GeodeticLengthOperator,
    FeatureLayerModule,
    GraphicModule
  ] = await window.$arcgis.import([
    "@arcgis/core/Map.js",
    "@arcgis/core/views/MapView.js",
    "@arcgis/core/layers/GraphicsLayer.js",
    "@arcgis/core/layers/GeoJSONLayer.js",
    "@arcgis/core/layers/TileLayer.js",
    "@arcgis/core/widgets/Sketch/SketchViewModel.js",
    "@arcgis/core/geometry/operators/simplifyOperator.js",
    "@arcgis/core/geometry/operators/geodeticAreaOperator.js",
    "@arcgis/core/geometry/operators/geodeticLengthOperator.js",
    "@arcgis/core/layers/FeatureLayer.js",
    "@arcgis/core/Graphic.js"
  ]);
  simplifyOperator = SimplifyOperator;
  geodeticAreaOperator = GeodeticAreaOperator;
  geodeticLengthOperator = GeodeticLengthOperator;
  FeatureLayer = FeatureLayerModule;
  Graphic = GraphicModule;
  featureLayerUrl = config.featureLayerUrl;
  if (config.questionnaire.geometryType === "polygon" &&
      config.questionnaire.geometryMeasurements?.polygon) {
    await geodeticAreaOperator.load();
  }
  if (config.questionnaire.geometryType === "polyline" &&
      config.questionnaire.geometryMeasurements?.polyline) {
    await geodeticLengthOperator.load();
  }
  const map = new Map({
    basemap: config.map.basemap
  });

  configureBackgroundLayers(map, GeoJSONLayer, FeatureLayer, TileLayer);

  graphicsLayer = new GraphicsLayer({ title: text("responseFeaturesLayer") });
  map.add(graphicsLayer);

  view = new MapView({
    container: "viewDiv",
    map,
    center: config.map.initialView.type === "center"
      ? config.map.initialView.center
      : undefined,
    zoom: config.map.initialView.type === "center"
      ? config.map.initialView.zoom
      : undefined,
    spatialReference: { wkid: 3857 },
    popup: {
      dockEnabled: false,
      dockOptions: {
        buttonEnabled: false
      },
      visibleElements: {
        actionBar: false,
        collapseButton: false
      }
    }
  });

  await view.when();
  if (config.map.initialView.type === "extent") {
    await view.goTo({
      xmin: config.map.initialView.extent[0],
      ymin: config.map.initialView.extent[1],
      xmax: config.map.initialView.extent[2],
      ymax: config.map.initialView.extent[3],
      spatialReference: { wkid: config.map.initialView.wkid ?? 3857 }
    });
  }
  sketchViewModel = new SketchViewModel({
    view,
    layer: graphicsLayer,
    snappingOptions: {
      enabled: snappingSettings.enabled,
      featureEnabled: true,
      selfEnabled: false,
      distance: snappingSettings.distance,
      featureSources: [{ layer: graphicsLayer, enabled: true }]
    }
  });
  sketchViewModel.on("create", handleSketchEvent);
  sketchViewModel.on("update", handleGeometryUpdateEvent);
  renderSnappingSourceOptions();
  respondentStepButton.disabled = false;
  setTranslatedStatus("mapReady");
}

function configureBackgroundLayers(map, GeoJSONLayer, FeatureLayer, TileLayer) {
  backgroundLayerStates = [];
  const layerConfigs = config.map.backgroundLayers ?? [];
  const enabledLayers = layerConfigs.filter((layer) => layer.enabled);
  if (!enabledLayers.length) {
    mapLayerPanel.hidden = true;
    return;
  }

  for (const layerConfig of enabledLayers) {
    const row = document.createElement("section");
    row.className = "map-layer-entry";

    const label = document.createElement("label");
    label.className = "map-layer-toggle";
    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.checked = Boolean(layerConfig.visibleByDefault);
    label.append(toggle, document.createTextNode(layerConfig.title));

    const status = document.createElement("p");
    status.className = "map-layer-status";
    status.setAttribute("role", "status");

    const attribution = document.createElement("p");
    attribution.className = "map-layer-attribution";
    row.append(label, status, attribution);
    mapLayerOptions.append(row);
    const layerState = {
      id: layerConfig.id,
      type: layerConfig.type ?? "geojson",
      layer: null,
      toggle,
      label,
      status,
      attribution,
      snappingEnabled: false,
      statusKey: "layerNotLoaded",
      errorMessage: "",
      loadPromise: null,
      snappable: layerConfig.type !== "tile"
    };
    backgroundLayerStates.push(layerState);
    renderLayerAttribution(layerState, layerConfig);
    updateBackgroundLayerStatus(layerState);

    const Layer = layerConfig.type === "feature"
      ? FeatureLayer
      : layerConfig.type === "tile"
        ? TileLayer
        : GeoJSONLayer;
    const layerOptions = {
      url: new URL(layerConfig.url, document.baseURI).href,
      title: layerConfig.title,
      visible: false
    };
    if (layerConfig.type !== "tile") {
      layerOptions.popupEnabled = layerConfig.popupEnabled === true;
    }
    if (layerConfig.popupFields || layerConfig.popupExpressions) {
      const popupTemplate = {
        title: layerConfig.popupTitle ?? layerConfig.title,
        content: layerConfig.popupFields ? [{
          type: "fields",
          fieldInfos: layerConfig.popupFields.map((field) => ({
            fieldName: field.fieldName,
            label: field.label
          }))
        }] : ""
      };
      if (layerConfig.popupExpressions) {
        popupTemplate.expressionInfos = layerConfig.popupExpressions.map(
          (expression) => ({
            name: expression.name,
            expression: expression.expression
          })
        );
      }
      layerOptions.popupTemplate = popupTemplate;
    }
    if (layerConfig.type !== "tile" &&
        !(layerConfig.type === "feature" && layerConfig.useServiceRenderer === true)) {
      layerOptions.renderer = createBackgroundRenderer(layerConfig);
    }
    const layer = new Layer(layerOptions);
    if (layerConfig.type === "tile") {
      map.add(layer, 0);
    } else {
      map.add(layer);
    }
    layerState.layer = layer;
    toggle.addEventListener("change", () => {
      void setBackgroundLayerVisibility(layerState);
    });
    if (toggle.checked) {
      void setBackgroundLayerVisibility(layerState);
    }
  }
}

function updateBackgroundLayerLanguage() {
  backgroundLayerStates.forEach((layerState) => {
    const layerConfig = config.map.backgroundLayers.find((item) => item.id === layerState.id);
    if (!layerConfig) {
      return;
    }
    layerState.label.replaceChildren(
      layerState.toggle,
      document.createTextNode(layerConfig.title)
    );
    layerState.layer.title = layerConfig.title;
    renderLayerAttribution(layerState, layerConfig);
    updateBackgroundLayerStatus(layerState);
  });
  renderSnappingSourceOptions();
}

function renderLayerAttribution(layerState, layerConfig) {
  const attributionParts = [
    `${layerConfig.source}. ${layerConfig.license}`,
    layerConfig.dataDate ? text("layerDataDate", { date: layerConfig.dataDate }) : "",
    layerConfig.transformation ?? ""
  ].filter(Boolean);
  layerState.attribution.replaceChildren(
    document.createTextNode(`${attributionParts.join(" ")} `)
  );
  if (layerConfig.licenseUrl) {
    const licenseUrl = new URL(layerConfig.licenseUrl, document.baseURI);
    if (!["http:", "https:"].includes(licenseUrl.protocol)) {
      throw new Error("Lisenssitiedon linkin pitää käyttää HTTP- tai HTTPS-yhteyttä.");
    }
    const link = document.createElement("a");
    link.href = licenseUrl.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = text("moreInformation");
    layerState.attribution.append(link);
  }
}

function updateBackgroundLayerStatus(layerState) {
  const values = layerState.statusKey === "layerLoadFailed"
    ? { error: layerState.errorMessage }
    : {};
  layerState.status.textContent = text(layerState.statusKey, values);
  layerState.status.classList.toggle(
    "map-layer-status--error",
    layerState.statusKey === "layerLoadFailed"
  );
}

function createBackgroundRenderer(layerConfig) {
  if (layerConfig.geometryType === "polyline") {
    return {
      type: "simple",
      symbol: {
        type: "simple-line",
        color: layerConfig.color ?? [210, 105, 30, 190],
        width: layerConfig.width ?? 1
      }
    };
  }
  return {
    type: "simple",
    symbol: {
      type: "simple-marker",
      color: layerConfig.color ?? [34, 91, 126, 220],
      size: layerConfig.size ?? 5,
      outline: {
        color: [255, 255, 255, 220],
        width: 0.5
      }
    }
  };
}

async function setBackgroundLayerVisibility(layerState) {
  const { layer, toggle } = layerState;
  if (!toggle.checked) {
    layer.visible = false;
    renderSnappingSourceOptions();
    return;
  }

  if (!layerState.loadPromise) {
    toggle.disabled = true;
    layerState.statusKey = "layerLoading";
    updateBackgroundLayerStatus(layerState);
    layerState.loadPromise = layer.load();
  }

  try {
    await layerState.loadPromise;
    if (layerState.type === "feature" && layer.popupEnabled && !layer.popupTemplate) {
      layer.popupTemplate = {
        title: layer.title,
        content: [{
          type: "fields",
          fieldInfos: layer.fields.map((field) => ({
            fieldName: field.name,
            label: field.alias,
            visible: true
          }))
        }]
      };
    }
    layer.visible = toggle.checked;
    layerState.statusKey = "layerLoaded";
    updateBackgroundLayerStatus(layerState);
  } catch (error) {
    layer.visible = false;
    toggle.checked = false;
    toggle.disabled = true;
    layerState.statusKey = "layerLoadFailed";
    layerState.errorMessage = error.message;
    updateBackgroundLayerStatus(layerState);
    renderSnappingSourceOptions();
    return;
  }
  toggle.disabled = false;
  renderSnappingSourceOptions();
}

function renderSnappingSourceOptions() {
  const responseLayerLabel = document.createElement("label");
  responseLayerLabel.className = "snapping-source-option";
  const responseLayerCheckbox = document.createElement("input");
  responseLayerCheckbox.type = "checkbox";
  responseLayerCheckbox.checked = snappingSettings.responseLayerEnabled;
  responseLayerCheckbox.addEventListener("change", () => {
    snappingSettings.responseLayerEnabled = responseLayerCheckbox.checked;
    applySnappingOptions();
  });
  const responseLayerText = document.createElement("span");
  responseLayerText.textContent = text("responseFeaturesLayer");
  responseLayerLabel.append(responseLayerCheckbox, responseLayerText);

  const backgroundLayerOptions = backgroundLayerStates
    .filter((layerState) => layerState.snappable)
    .map((layerState) => {
      const label = document.createElement("label");
      label.className = "snapping-source-option";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = layerState.snappingEnabled;
      checkbox.addEventListener("change", () => {
        layerState.snappingEnabled = checkbox.checked;
        if (checkbox.checked && !layerState.toggle.checked) {
          layerState.toggle.checked = true;
          void setBackgroundLayerVisibility(layerState);
        } else {
          applySnappingOptions();
        }
      });
      const layerLabel = document.createElement("span");
      layerLabel.textContent = layerState.layer.title;
      label.append(checkbox, layerLabel);
      return label;
    });

  snappingSourceOptions.replaceChildren(responseLayerLabel, ...backgroundLayerOptions);
  snappingSourceList.disabled = !snappingSettings.enabled;
  snappingEnabledLabel.textContent = text(
    snappingSettings.enabled ? "disableSnappingLabel" : "enableSnappingLabel"
  );
  applySnappingOptions();
}

function applySnappingOptions() {
  if (!sketchViewModel) {
    return;
  }
  const snappingOptions = sketchViewModel.snappingOptions;
  const sources = [];
  if (snappingSettings.responseLayerEnabled) {
    sources.push({ layer: graphicsLayer, enabled: true });
  }
  backgroundLayerStates.forEach((layerState) => {
    if (layerState.snappable && layerState.snappingEnabled &&
        layerState.toggle.checked && layerState.layer?.visible) {
      sources.push({ layer: layerState.layer, enabled: true });
    }
  });

  snappingOptions.enabled = snappingSettings.enabled;
  snappingOptions.featureEnabled = true;
  snappingOptions.selfEnabled = false;
  snappingOptions.distance = snappingSettings.distance;
  snappingOptions.featureSources.removeAll();
  snappingOptions.featureSources.addMany(sources);
}

function validateConfig(config) {
  const geometryTypes = ["point", "polyline", "polygon"];
  const fieldTypes = ["text", "textarea", "number", "date", "email", "tel", "select", "multiselect"];
  const questionnaire = config?.questionnaire;
  if (!config || typeof config.id !== "string" ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(config.id) ||
      typeof config.appTitle !== "string" ||
      typeof config.active !== "boolean" ||
      typeof config.featureLayerUrl !== "string" || !config.map?.basemap ||
      !config.map.initialView || !geometryTypes.includes(questionnaire?.geometryType) ||
      !Array.isArray(questionnaire.respondent?.fields) ||
      !Array.isArray(questionnaire.features?.fields) ||
      !questionnaire.systemFields?.localId || !questionnaire.systemFields?.responseId ||
      !questionnaire.steps || !questionnaire.respondent.title ||
      !questionnaire.respondent.description || !questionnaire.features.title ||
      !questionnaire.features.description || !questionnaire.help ||
      !Array.isArray(questionnaire.help.digitizingItems) ||
      !Array.isArray(questionnaire.help.geometryEditingItems) ||
      !questionnaire.buttons || !questionnaire.features.tableTitle ||
      !questionnaire.features.idColumnLabel || !questionnaire.features.actionsColumnLabel) {
    throw new Error("Asetustiedoston kyselyn, kartan tai kohdetyypin määritys puuttuu tai on virheellinen.");
  }
  const backgroundLayers = config.map.backgroundLayers ?? [];
  if (!Array.isArray(backgroundLayers) ||
      backgroundLayers.some((layer) =>
        !layer || typeof layer.id !== "string" || typeof layer.title !== "string" ||
        typeof layer.url !== "string" ||
        (layer.type !== undefined && !["geojson", "feature", "tile"].includes(layer.type)) ||
        (layer.useServiceRenderer !== undefined &&
          typeof layer.useServiceRenderer !== "boolean") ||
        (layer.useServiceRenderer === true && layer.type !== "feature") ||
        (layer.popupEnabled !== undefined && typeof layer.popupEnabled !== "boolean") ||
        (layer.popupEnabled === true && layer.type !== "feature") ||
        (layer.popupTitle !== undefined &&
          (typeof layer.popupTitle !== "string" || !layer.popupTitle.trim())) ||
        (layer.popupFields !== undefined &&
          (layer.type !== "feature" || layer.popupEnabled !== true ||
           !Array.isArray(layer.popupFields) || layer.popupFields.length === 0 ||
           layer.popupFields.some((field) =>
             !field || typeof field.fieldName !== "string" || !field.fieldName.trim() ||
             typeof field.label !== "string" || !field.label.trim()))) ||
        (layer.popupExpressions !== undefined &&
          (layer.type !== "feature" || layer.popupEnabled !== true ||
           !Array.isArray(layer.popupExpressions) || layer.popupExpressions.length === 0 ||
           layer.popupExpressions.some((expression) =>
             !expression || typeof expression.name !== "string" || !expression.name.trim() ||
             typeof expression.expression !== "string" || !expression.expression.trim()) ||
           new Set(layer.popupExpressions.map((expression) => expression.name)).size !==
             layer.popupExpressions.length)) ||
        (layer.popupFields !== undefined &&
          layer.popupFields.some((field) =>
            field.fieldName.startsWith("expression/") &&
            (!Array.isArray(layer.popupExpressions) ||
             !layer.popupExpressions.some((expression) =>
               `expression/${expression.name}` === field.fieldName)))) ||
        (layer.type !== "tile" && !["point", "polyline"].includes(layer.geometryType)) ||
        typeof layer.enabled !== "boolean")) {
    throw new Error("Asetustiedoston taustatasojen määritys on virheellinen.");
  }
  if (isUnresolvedUrl(config.featureLayerUrl) ||
      backgroundLayers.some((layer) =>
        ["feature", "tile"].includes(layer.type) && isUnresolvedUrl(layer.url))) {
    throw new Error("ArcGIS-palveluosoite puuttuu. Käytä paikallista .local.json-asetusta tai julkaisuhetkellä täydennettyä asetusta.");
  }
  const requiredLabels = [
    questionnaire.steps.respondent,
    questionnaire.steps.features,
    questionnaire.steps.submission,
    ...(questionnaire.networkOverview ? [
      questionnaire.steps.networkStatus,
      questionnaire.networkOverview.title,
      questionnaire.networkOverview.description,
      questionnaire.buttons.saveNetworkStatus,
      questionnaire.buttons.saveNetworkStatusEdit
    ] : []),
    questionnaire.featureActionLabel,
    questionnaire.submitLabel,
    questionnaire.optionalLabel,
    questionnaire.requiredFieldMessage,
    questionnaire.selectPlaceholder,
    questionnaire.help.digitizingTitle,
    questionnaire.help.digitizingButton,
    questionnaire.help.geometryEditingTitle,
    questionnaire.help.geometryEditingButton,
    ...Object.values(questionnaire.buttons)
  ];
  if (requiredLabels.some((label) => typeof label !== "string" || !label.trim()) ||
      [...questionnaire.help.digitizingItems, ...questionnaire.help.geometryEditingItems]
        .some((item) => typeof item !== "string" || !item.trim())) {
    throw new Error("Asetustiedoston kyselyn otsikoista, painikkeista tai ohjeista puuttuu tekstiä.");
  }
  if (questionnaire.networkOverview !== undefined &&
      (!questionnaire.networkOverview ||
       !Array.isArray(questionnaire.networkOverview.fields))) {
    throw new Error("Ampumarataverkoston yleistilan määritys puuttuu tai on virheellinen.");
  }

  if (config.map.initialView.type === "center") {
    if (!Array.isArray(config.map.initialView.center) ||
        config.map.initialView.center.length !== 2 ||
        !config.map.initialView.center.every(Number.isFinite) ||
        !Number.isFinite(config.map.initialView.zoom)) {
      throw new Error("Asetustiedoston aloitusnäkymän keskipiste tai zoomaustaso on virheellinen.");
    }
  } else if (config.map.initialView.type === "extent") {
    const extent = config.map.initialView.extent;
    if (!Array.isArray(extent) || extent.length !== 4 ||
        !extent.every(Number.isFinite) || extent[0] >= extent[2] || extent[1] >= extent[3]) {
      throw new Error("Asetustiedoston aloitusnäkymän rajauslaatikko on virheellinen.");
    }
  } else {
    throw new Error("Aloitusnäkymän tyypin pitää olla center tai extent.");
  }

  const fields = [
    ...questionnaire.respondent.fields,
    ...questionnaire.features.fields,
    ...(questionnaire.networkOverview?.fields ?? [])
  ];
  const names = fields.map((field) => field.name);
  if (new Set(names).size !== names.length ||
      names.includes(questionnaire.systemFields.localId) ||
      names.includes(questionnaire.systemFields.responseId) ||
      questionnaire.systemFields.localId === questionnaire.systemFields.responseId) {
    throw new Error("Asetustiedoston kenttien ja järjestelmätunnisteiden nimien on oltava yksilöllisiä.");
  }
  fields.forEach((field) => {
    if (typeof field.name !== "string" || !field.name.trim() ||
        typeof field.label !== "string" || !field.label.trim() ||
        !fieldTypes.includes(field.type) ||
        typeof field.required !== "boolean") {
      throw new Error("Asetustiedostossa on virheellinen kenttämääritys.");
    }
    if (field.validation != null && typeof field.validation !== "object") {
      throw new Error(`Kentän ${field.label} validointimääritys ei kelpaa.`);
    }
    if (field.sectionTitle !== undefined &&
        (typeof field.sectionTitle !== "string" || !field.sectionTitle.trim())) {
      throw new Error(`Kentän ${field.label} alaosion otsikko ei kelpaa.`);
    }
    if (["select", "multiselect"].includes(field.type) &&
        (!Array.isArray(field.options) || field.options.length === 0 ||
          field.options.some((option) => !option.label || option.value == null))) {
      throw new Error(`Valintakentän ${field.label} vaihtoehdot puuttuvat tai ovat virheelliset.`);
    }
    if (["select", "multiselect"].includes(field.type) &&
        new Set(field.options.map((option) => String(option.value))).size !== field.options.length) {
      throw new Error(`Valintakentän ${field.label} vaihtoehtojen arvojen pitää olla yksilöllisiä.`);
    }
    if (field.defaultValue !== undefined &&
        (field.type !== "select" ||
         !field.options.some((option) => String(option.value) === String(field.defaultValue)))) {
      throw new Error(`Kentän ${field.label} oletusarvo ei kelpaa.`);
    }
    if (field.visibleWhen != null) {
      const dependency = fields.find((candidate) => candidate.name === field.visibleWhen.field);
      if (!dependency || !["select", "multiselect"].includes(dependency.type) ||
          !Array.isArray(dependency.options) ||
          !Array.isArray(field.visibleWhen.values) || field.visibleWhen.values.length === 0 ||
          field.visibleWhen.values.some((value) =>
            !dependency.options.some((option) => String(option.value) === String(value)))) {
        throw new Error(`Kentän ${field.label} näyttöehto ei kelpaa.`);
      }
    }
    if (field.inlineWith != null) {
      const dependency = fields.find((candidate) =>
        candidate.name === field.inlineWith.field
      );
      if (!dependency || dependency.type !== "multiselect" ||
          !dependency.options.some((option) =>
            String(option.value) === String(field.inlineWith.value)
          ) ||
          field.visibleWhen?.field !== dependency.name ||
          !field.visibleWhen.values.includes(field.inlineWith.value)) {
        throw new Error(`Kentän ${field.label} sijoittelu valintavaihtoehdon viereen ei kelpaa.`);
      }
    }
    if (field.satisfiesCompletion !== undefined &&
        typeof field.satisfiesCompletion !== "boolean") {
      throw new Error(`Kentän ${field.label} vastaustason täyttöasetus ei kelpaa.`);
    }
  });
  Object.entries(questionnaire.geometryMeasurements ?? {}).forEach(([type, measurement]) => {
    if (measurement && (!geometryTypes.includes(type) ||
        typeof measurement.label !== "string" || !measurement.label.trim() ||
        typeof measurement.unit !== "string" ||
        !Number.isInteger(measurement.precision) ||
        measurement.precision < 0 || measurement.precision > 6)) {
      throw new Error(`Geometriatyypin ${type} mittausmääritys ei kelpaa.`);
    }
  });
  if (questionnaire.geometryType === "point" && questionnaire.geometryMeasurements?.point) {
    throw new Error("Pistemäisille kohteille ei voi määrittää pinta-ala- tai pituusmittausta.");
  }
}

function isUnresolvedUrl(value) {
  return /^__[A-Z0-9_]+__$/.test(value);
}

function configureQuestionnaireUi() {
  const questionnaire = config.questionnaire;
  document.querySelector("#questionnaire-intro").textContent = questionnaire.introduction ?? "";
  document.querySelector("#respondent-step-label").textContent = questionnaire.steps.respondent;
  document.querySelector("#features-step-label").textContent = questionnaire.steps.features;
  document.querySelector("#submission-step-label").textContent = questionnaire.steps.submission;
  networkStatusStep.hidden = !questionnaire.networkOverview;
  networkStatusStepNumber.textContent = questionnaire.networkOverview ? "3" : "";
  submissionStepNumber.textContent = questionnaire.networkOverview ? "4" : "3";
  if (questionnaire.networkOverview) {
    networkStatusStepLabel.textContent = questionnaire.steps.networkStatus;
    document.querySelector("#network-status-title").textContent =
      questionnaire.networkOverview.title;
    networkStatusIntro.textContent = questionnaire.networkOverview.description;
    document.querySelector("#cancel-network-status-button").textContent =
      questionnaire.buttons.cancel;
    saveNetworkStatusButton.textContent = appState.networkOverview
      ? questionnaire.buttons.saveNetworkStatusEdit
      : questionnaire.buttons.saveNetworkStatus;
    renderFields(networkStatusFields, questionnaire.networkOverview.fields, "network-status");
  } else {
    networkStatusFields.replaceChildren();
  }
  document.querySelector("#respondent-title").textContent = questionnaire.respondent.title;
  document.querySelector("#respondent-intro").textContent = questionnaire.respondent.description;
  document.querySelector("#feature-title").textContent = questionnaire.features.title;
  document.querySelector("#feature-dialog .form-intro").textContent = questionnaire.features.description;
  createFeatureButton.textContent = questionnaire.featureActionLabel;
  document.querySelector("#digitizing-help-title").textContent = questionnaire.help.digitizingTitle;
  document.querySelector("#geometry-edit-help-title").textContent = questionnaire.help.geometryEditingTitle;
  document.querySelector("#features-table-title").textContent = questionnaire.features.tableTitle;
  document.querySelector("#submit-response-button").textContent = questionnaire.submitLabel;
  document.querySelector("#respondent-title").parentElement.querySelector("[data-close-dialog]").textContent =
    questionnaire.buttons.cancel;
  document.querySelector("#respondent-submit").textContent = questionnaire.buttons.saveRespondent;
  document.querySelector("#cancel-feature-button").textContent = questionnaire.buttons.cancelFeature;
  document.querySelector("#save-feature-button").textContent = questionnaire.buttons.saveFeature;
  document.querySelector("#close-features-table-button").textContent = questionnaire.buttons.close;
  document.querySelector("#close-digitizing-help-button").textContent = questionnaire.buttons.close;
  document.querySelector("#close-geometry-edit-help-button").textContent = questionnaire.buttons.close;
  digitizingHelpButton.textContent = questionnaire.help.digitizingButton;
  geometryEditHelpButton.textContent = questionnaire.help.geometryEditingButton;
  viewFeaturesButton.textContent = questionnaire.buttons.viewFeatures;
  document.querySelector("#digitizing-help-list").replaceChildren(
    ...questionnaire.help.digitizingItems.map(createHelpItem)
  );
  document.querySelector("#geometry-edit-help-list").replaceChildren(
    ...questionnaire.help.geometryEditingItems.map(createHelpItem)
  );
  renderFields(respondentFields, questionnaire.respondent.fields, "respondent");
  renderFields(featureFields, questionnaire.features.fields, "feature");

  const headers = [questionnaire.features.idColumnLabel];
  headers.push(...questionnaire.features.fields.map((field) => field.label));
  if (getMeasurementConfig()) {
    headers.push(getMeasurementConfig().label);
  }
  headers.push(questionnaire.features.actionsColumnLabel);
  featuresTableHeaderRow.replaceChildren(...headers.map((label) => {
    const header = document.createElement("th");
    header.scope = "col";
    header.textContent = label;
    return header;
  }));
}

function createHelpItem(text) {
  const item = document.createElement("li");
  item.textContent = text;
  return item;
}

function renderFields(container, fields, prefix) {
  const fieldElements = [];
  let currentSection = null;
  fields.forEach((field, index) => {
    if (field.inlineWith) {
      return;
    }
    if (field.sectionTitle) {
      currentSection = document.createElement("fieldset");
      currentSection.className = "form-field-section";
      const legend = document.createElement("legend");
      legend.textContent = field.sectionTitle;
      currentSection.append(legend);
      fieldElements.push(currentSection);
    }

    const wrapper = document.createElement("div");
    wrapper.dataset.fieldWrapper = field.name;
    const inputId = `${prefix}-field-${index}`;
    const input = createFieldInput(field, inputId, fields, prefix);
    wrapper.hidden = Boolean(field.visibleWhen);
    if (field.type !== "multiselect") {
      const label = document.createElement("label");
      label.htmlFor = inputId;
      label.append(document.createTextNode(field.label));
      if (!field.required) {
        const optional = document.createElement("span");
        optional.textContent = ` (${config.questionnaire.optionalLabel})`;
        label.append(optional);
      }
      wrapper.append(label);
    } else if (!field.required) {
      const optional = document.createElement("span");
      optional.className = "field-optional";
      optional.textContent = ` (${config.questionnaire.optionalLabel})`;
      input.querySelector("legend").append(optional);
    }
    if (field.helpText) {
      const help = document.createElement("small");
      help.className = "field-help";
      help.id = `${inputId}-help`;
      help.textContent = field.helpText;
      input.setAttribute("aria-describedby", help.id);
      wrapper.append(input, help);
    } else {
      wrapper.append(input);
    }
    if (currentSection) {
      currentSection.append(wrapper);
    } else {
      fieldElements.push(wrapper);
    }
  });
  container.replaceChildren(...fieldElements);
  updateConditionalFields(container, fields);
}

function createFieldInput(field, inputId, fields = [], prefix = "feature") {
  if (field.type === "multiselect") {
    const fieldset = document.createElement("fieldset");
    fieldset.id = inputId;
    fieldset.className = "multi-select-field";
    fieldset.setAttribute("aria-required", String(field.required));
    const legend = document.createElement("legend");
    legend.textContent = field.label;
    fieldset.append(legend);
    field.options.forEach((choice, index) => {
      const optionRow = document.createElement("div");
      optionRow.className = "multi-select-option";
      const label = document.createElement("label");
      const checkbox = document.createElement("input");
      checkbox.id = `${inputId}-${index}`;
      checkbox.name = field.name;
      checkbox.type = "checkbox";
      checkbox.value = choice.value;
      checkbox.dataset.fieldName = field.name;
      checkbox.dataset.fieldType = field.type;
      const choiceLabel = document.createElement("span");
      choiceLabel.textContent = choice.label;
      label.append(checkbox, choiceLabel);
      optionRow.append(label);
      fields.filter((candidate) =>
        candidate.inlineWith?.field === field.name &&
        String(candidate.inlineWith.value) === String(choice.value)
      ).forEach((inlineField) => {
        const inlineWrapper = document.createElement("div");
        inlineWrapper.className = "multi-select-inline-field";
        inlineWrapper.dataset.fieldWrapper = inlineField.name;
        inlineWrapper.hidden = Boolean(inlineField.visibleWhen);
        const inlineId = `${prefix}-field-${fields.indexOf(inlineField)}`;
        const inlineInput = createFieldInput(inlineField, inlineId);
        const inlineLabel = document.createElement("label");
        inlineLabel.htmlFor = inlineId;
        inlineLabel.textContent = inlineField.label;
        inlineWrapper.append(inlineLabel, inlineInput);
        optionRow.append(inlineWrapper);
      });
      fieldset.append(optionRow);
    });
    return fieldset;
  }

  const input = field.type === "select"
    ? document.createElement("select")
    : field.type === "textarea"
      ? document.createElement("textarea")
      : document.createElement("input");
  input.id = inputId;
  input.name = field.name;
  input.dataset.fieldName = field.name;
  input.dataset.fieldType = field.type;
  input.required = field.required;
  if (field.autocomplete) {
    input.autocomplete = field.autocomplete;
  }
  const validation = field.validation ?? {};
  Object.entries({
    maxLength: "maxLength",
    minLength: "minLength",
    min: "min",
    max: "max",
    step: "step",
    pattern: "pattern"
  }).forEach(([key, property]) => {
    if (validation[key] != null) {
      input[property] = validation[key];
    }
  });
  if (field.type === "select") {
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = field.placeholder ?? config.questionnaire.selectPlaceholder;
    input.append(placeholder);
    field.options.forEach((choice) => {
      const option = document.createElement("option");
      option.value = choice.value;
      option.textContent = choice.label;
      option.defaultSelected = String(choice.value) === String(field.defaultValue);
      input.append(option);
    });
  } else if (field.type !== "textarea") {
    input.type = field.type;
  }
  return input;
}

function getFieldControls(container, field) {
  const controls = [...container.querySelectorAll("[data-field-name]")]
    .filter((control) => control.dataset.fieldName === field.name);
  return controls.length ? controls : [container];
}

function updateConditionalFields(container, fields) {
  fields.forEach((field) => {
    if (!field.visibleWhen) {
      return;
    }
    const dependency = fields.find((candidate) =>
      candidate.name === field.visibleWhen.field
    );
    const dependencyValues = String(getFieldValue(container, dependency) ?? "")
      .split(",")
      .filter(Boolean);
    const visible = field.visibleWhen.values.some((value) =>
      dependencyValues.includes(String(value))
    );
    const wrapper = [...container.querySelectorAll("[data-field-wrapper]")]
      .find((candidate) => candidate.dataset.fieldWrapper === field.name);
    if (!visible) {
      setFieldInputValue(container, field, "");
    }
    wrapper.hidden = !visible;
    getFieldControls(container, field).forEach((control) => {
      control.disabled = !visible;
    });
  });
}

function getMeasurementConfig() {
  if (config.questionnaire.geometryType === "point") {
    return null;
  }
  return config.questionnaire.geometryMeasurements?.[config.questionnaire.geometryType] ?? null;
}

function activateFeatureStep() {
  respondentStep.classList.remove("workflow-step-item--active");
  respondentStep.classList.add("workflow-step-item--complete");
  featuresStep.classList.remove("workflow-step-item--pending");
  featuresStep.classList.add("workflow-step-item--active");
  featuresStep.removeAttribute("aria-disabled");
  createFeatureButton.hidden = false;
  createFeatureButton.disabled = false;
  digitizingHelpButton.hidden = false;
  digitizingSettingsButton.hidden = false;
}

function activateSubmissionStep() {
  if (appState.features.length === 0 || !appState.respondent ||
      (config.questionnaire.networkOverview && !appState.networkOverview)) {
    lockSubmissionStep();
    return;
  }
  if (config.questionnaire.networkOverview) {
    networkStatusStep.classList.remove(
      "workflow-step-item--pending",
      "workflow-step-item--ready",
      "workflow-step-item--active"
    );
    networkStatusStep.classList.add("workflow-step-item--complete");
    networkStatusStep.removeAttribute("aria-disabled");
    networkStatusStepButton.disabled = false;
  }
  submissionStep.classList.remove("workflow-step-item--pending");
  submissionStep.classList.add("workflow-step-item--ready");
  submissionStep.removeAttribute("aria-disabled");
  submissionStepNote.textContent = text("featuresReadyForSubmission", {
    count: formatFeatureCount(appState.features.length)
  });
  submitResponseButton.hidden = false;
  submitResponseButton.disabled = appState.submissionInProgress || appState.submissionComplete;
  submitResponseButton.textContent = config.questionnaire.submitLabel;
}

function lockSubmissionStep() {
  submissionStep.classList.remove(
    "workflow-step-item--ready",
    "workflow-step-item--active"
  );
  submissionStep.classList.add("workflow-step-item--pending");
  submissionStep.setAttribute("aria-disabled", "true");
  submissionStepNote.textContent = appState.features.length === 0
    ? text("locked")
    : text("networkOverviewRequired");
  submitResponseButton.hidden = true;
  submitResponseButton.disabled = true;
}

function lockNetworkStatusStep() {
  if (!config.questionnaire.networkOverview) {
    return;
  }
  networkStatusStep.classList.remove(
    "workflow-step-item--ready",
    "workflow-step-item--complete",
    "workflow-step-item--active"
  );
  networkStatusStep.classList.add("workflow-step-item--pending");
  networkStatusStep.setAttribute("aria-disabled", "true");
  networkStatusStepButton.disabled = true;
}

function activateNetworkStatusStep() {
  if (!config.questionnaire.networkOverview) {
    activateSubmissionStep();
    return;
  }
  if (!appState.respondent) {
    lockNetworkStatusStep();
    lockSubmissionStep();
    return;
  }
  if (appState.features.length > 0) {
    featuresStep.classList.remove("workflow-step-item--active");
    featuresStep.classList.add("workflow-step-item--complete");
  }
  networkStatusStep.classList.remove(
    "workflow-step-item--pending",
    "workflow-step-item--active",
    "workflow-step-item--ready",
    "workflow-step-item--complete"
  );
  networkStatusStep.classList.add(appState.networkOverview
    ? "workflow-step-item--complete"
    : "workflow-step-item--ready");
  networkStatusStep.removeAttribute("aria-disabled");
  networkStatusStepButton.disabled = false;
  if (appState.networkOverview) {
    activateSubmissionStep();
  } else {
    lockSubmissionStep();
  }
}

function openNetworkStatusDialog() {
  if (!config.questionnaire.networkOverview || !appState.respondent ||
      appState.submissionComplete || appState.submissionInProgress ||
      activeDraft || activeGeometryEdit) {
    return;
  }
  config.questionnaire.networkOverview.fields.forEach((field) => {
    setFieldInputValue(networkStatusForm, field, appState.networkOverview?.[field.name]);
  });
  if (appState.features.length > 0) {
    featuresStep.classList.remove("workflow-step-item--active");
    featuresStep.classList.add("workflow-step-item--complete");
  }
  networkStatusStep.classList.remove(
    "workflow-step-item--ready",
    "workflow-step-item--complete"
  );
  networkStatusStep.classList.add("workflow-step-item--active");
  networkStatusStepButton.disabled = true;
  saveNetworkStatusButton.textContent = appState.networkOverview
    ? config.questionnaire.buttons.saveNetworkStatusEdit
    : config.questionnaire.buttons.saveNetworkStatus;
  updateNetworkStatusSubmitState();
  networkStatusDialog.showModal();
}

function completeWorkflow() {
  const steps = [respondentStep, featuresStep];
  if (config.questionnaire.networkOverview) {
    steps.push(networkStatusStep);
  }
  steps.push(submissionStep);
  steps.forEach((step) => {
    step.classList.remove(
      "workflow-step-item--active",
      "workflow-step-item--pending",
      "workflow-step-item--ready"
    );
    step.classList.add("workflow-step-item--complete");
    step.removeAttribute("aria-disabled");
  });
  const completedRespondentStep = document.createElement("span");
  completedRespondentStep.className = "workflow-step";
  completedRespondentStep.append(...respondentStepButton.childNodes);
  respondentStepButton.replaceWith(completedRespondentStep);
  if (config.questionnaire.networkOverview) {
    const completedNetworkStatusStep = document.createElement("span");
    completedNetworkStatusStep.className = "workflow-step";
    completedNetworkStatusStep.append(...networkStatusStepButton.childNodes);
    networkStatusStepButton.replaceWith(completedNetworkStatusStep);
  }
  submissionStepNote.textContent = text("ready");
}

function formatFeatureCount(count) {
  return text(count === 1 ? "featureSingular" : "featurePlural", { count });
}

function deleteFeature(featureId) {
  if (appState.submissionComplete || appState.submissionInProgress || activeGeometryEdit) {
    return;
  }

  const featureIndex = appState.features.findIndex((feature) => feature.id === featureId);
  const graphic = graphicsLayer.graphics.find((candidate) =>
    candidate.attributes?.[config.questionnaire.systemFields.localId] === featureId
  );
  if (featureIndex === -1 || !graphic) {
    setTranslatedStatus("featureNotFoundForDeletion", {}, true);
    return;
  }

  appState.features.splice(featureIndex, 1);
  graphicsLayer.remove(graphic);
  renderFeaturesTable();

  if (appState.features.length === 0) {
    featuresStep.classList.remove("workflow-step-item--complete");
    featuresStep.classList.add("workflow-step-item--active");
    if (config.questionnaire.networkOverview) {
      activateNetworkStatusStep();
    } else {
      lockSubmissionStep();
    }
  } else if (config.questionnaire.networkOverview) {
    activateNetworkStatusStep();
  } else {
    activateSubmissionStep();
  }

  setTranslatedStatus("featureDeleted", {
    count: formatFeatureCount(appState.features.length)
  });
}

function renderFeaturesTable() {
  const rows = appState.features.map((feature) => {
    const row = document.createElement("tr");
    const idCell = document.createElement("td");
    idCell.textContent = feature.id;
    row.append(idCell);
    config.questionnaire.features.fields.forEach((field) => {
      row.append(createEditableCell(feature, field));
    });
    const measurementConfig = getMeasurementConfig();
    if (measurementConfig) {
      const measurementCell = document.createElement("td");
      measurementCell.textContent = formatMeasurement(feature.measurement, measurementConfig.precision);
      row.append(measurementCell);
    }

    const actionsCell = document.createElement("td");
    const actions = document.createElement("div");
    actions.className = "feature-row-actions";
    const geometryButton = document.createElement("button");
    geometryButton.className = "secondary-button geometry-edit-button";
    geometryButton.type = "button";
    geometryButton.textContent = config.questionnaire.buttons.editGeometry;
    geometryButton.dataset.action = "edit-geometry";
    geometryButton.dataset.featureId = feature.id;
    geometryButton.disabled = appState.submissionComplete || appState.submissionInProgress;
    actions.append(geometryButton);

    const deleteButton = document.createElement("button");
    deleteButton.className = "secondary-button delete-feature-button";
    deleteButton.type = "button";
    deleteButton.textContent = config.questionnaire.buttons.deleteFeature;
    deleteButton.dataset.action = "delete-feature";
    deleteButton.dataset.featureId = feature.id;
    deleteButton.disabled = appState.submissionComplete || appState.submissionInProgress;
    actions.append(deleteButton);
    actionsCell.append(actions);
    row.append(actionsCell);
    return row;
  });

  if (rows.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = config.questionnaire.features.fields.length + 2 +
      (getMeasurementConfig() ? 1 : 0);
    cell.textContent = config.questionnaire.features.emptyMessage;
    row.append(cell);
    rows.push(row);
  }

  featuresTableBody.replaceChildren(...rows);
  featuresTableCount.textContent = formatFeatureCount(appState.features.length);
}

function createEditableCell(feature, field) {
  const cell = document.createElement("td");
  cell.className = "editable-cell";
  cell.dataset.featureId = feature.id;
  cell.dataset.field = field.name;

  const content = document.createElement("div");
  content.className = "editable-cell-content";
  const value = document.createElement("span");
  value.textContent = formatFieldValue(feature.attributes[field.name], field);
  content.append(value);

  const button = document.createElement("button");
  button.className = "table-icon-button";
  button.type = "button";
  button.textContent = "✎";
  button.setAttribute("aria-label", `${config.questionnaire.buttons.editField} ${field.label}, ${feature.id}`);
  button.title = `${config.questionnaire.buttons.editField}: ${field.label}`;
  button.dataset.action = "edit-field";
  button.dataset.featureId = feature.id;
  button.dataset.field = field.name;
  button.disabled = appState.submissionComplete || appState.submissionInProgress;
  cell.append(content, button);
  return cell;
}

function startFieldEditing(button) {
  if (appState.submissionComplete || appState.submissionInProgress) {
    return;
  }
  const feature = appState.features.find((item) => item.id === button.dataset.featureId);
  if (!feature) {
    setTranslatedStatus("featureNotFound", {}, true);
    return;
  }
  if (featuresTableBody.querySelector(".editable-cell-editor")) {
    setTranslatedStatus("finishFieldEditing");
    return;
  }

  const { field: fieldName } = button.dataset;
  const field = config.questionnaire.features.fields.find((item) => item.name === fieldName);
  const cell = button.closest("td");
  const editor = createFieldInput(field, `edit-${feature.id}-${field.name}`);
  editor.classList.add("editable-cell-editor");
  if (field.type === "textarea") {
    editor.classList.add("editable-cell-editor--multiline");
  }
  editor.setAttribute("aria-label", field.label);
  setFieldInputValue(editor, field, feature.attributes[field.name]);

  const saveButton = createEditIconButton(
    "✓",
    `${config.questionnaire.buttons.saveField} ${field.label}`,
    "save-field"
  );
  saveButton.dataset.featureId = feature.id;
  saveButton.dataset.field = field.name;
  const cancelButton = createEditIconButton(
    "×",
    `${config.questionnaire.buttons.cancelField} ${field.label}`,
    "cancel-field"
  );
  cancelButton.dataset.featureId = feature.id;
  cancelButton.dataset.field = field.name;

  const content = document.createElement("div");
  content.className = "editable-cell-content";
  content.append(editor);
  cell.replaceChildren(content, saveButton, cancelButton);
  editor.focus();
}

function createEditIconButton(icon, label, action) {
  const button = document.createElement("button");
  button.className = "table-icon-button";
  button.type = "button";
  button.textContent = icon;
  button.setAttribute("aria-label", label);
  button.title = label;
  button.dataset.action = action;
  return button;
}

function saveFieldEditing(button) {
  const { featureId, field: fieldName } = button.dataset;
  const field = config.questionnaire.features.fields.find((item) => item.name === fieldName);
  const feature = appState.features.find((item) => item.id === featureId);
  const cell = button.closest("td");
  const editor = cell.querySelector(".editable-cell-editor");
  if (!fieldIsComplete(editor, field)) {
    const controls = getFieldControls(editor, field);
    const invalidControl = controls.find((control) => !control.checkValidity());
    if (invalidControl) {
      invalidControl.reportValidity();
    } else if (field.type === "multiselect" && field.required) {
      controls[0].setCustomValidity(`${field.label} ${config.questionnaire.requiredFieldMessage}`);
      controls[0].reportValidity();
      controls[0].setCustomValidity("");
    }
    return;
  }

  const value = getFieldValue(editor, field);
  feature.attributes[field.name] = value;
  const graphic = graphicsLayer.graphics.find((candidate) =>
    candidate.attributes?.[config.questionnaire.systemFields.localId] === featureId
  );
  if (graphic) {
    graphic.attributes = { ...graphic.attributes, [field.name]: value };
  }
  renderFeaturesTable();
  setTranslatedStatus("fieldSaved", { field: field.label });
}

function formatFieldValue(value, field) {
  if (value == null || value === "") {
    return "—";
  }
  if (field.type === "select") {
    return field.options.find((option) => String(option.value) === String(value))?.label ?? value;
  }
  if (field.type === "multiselect") {
    return String(value).split(",").filter(Boolean).map((selectedValue) =>
      field.options.find((option) => String(option.value) === selectedValue)?.label ?? selectedValue
    ).join(", ");
  }
  if (field.type === "date" && Number.isFinite(value)) {
    return new Date(value).toLocaleDateString(currentLanguage === "sv" ? "sv-SE" : "fi-FI");
  }
  return String(value);
}

function startGeometryEditing(featureId) {
  if (appState.submissionComplete || appState.submissionInProgress || activeGeometryEdit) {
    return;
  }
  const feature = appState.features.find((item) => item.id === featureId);
  const graphic = graphicsLayer.graphics.find((candidate) =>
    candidate.attributes?.[config.questionnaire.systemFields.localId] === featureId
  );
  if (!feature || !graphic) {
    setTranslatedStatus("geometryNotFound", {}, true);
    return;
  }

  featuresTableDialog.close();
  activeGeometryEdit = {
    feature,
    graphic,
    originalGeometry: graphic.geometry.clone()
  };
  geometryEditActions.hidden = false;
  geometryEditHelpButton.hidden = false;
  createFeatureButton.disabled = true;
  respondentStepButton.disabled = true;
  viewFeaturesButton.disabled = true;
  cancelDrawingButton.hidden = true;
  setTranslatedStatus("geometryEditStarted");
  try {
    sketchViewModel.update(graphic, {
      tool: config.questionnaire.geometryType === "point" ? "transform" : "reshape"
    });
  } catch (error) {
    finishGeometryEditing(false);
    setTranslatedStatus("geometryEditStartFailed", { error: error.message }, true);
  }
}

function handleGeometryUpdateEvent(event) {
  if (!activeGeometryEdit) {
    return;
  }
  if (event.state === "complete") {
    try {
      if (!isValidGeometry(activeGeometryEdit.graphic.geometry)) {
        finishGeometryEditing(false);
        setTranslatedStatus("invalidGeometryRestored", {}, true);
        return;
      }
      const measurement = calculateMeasurement(activeGeometryEdit.graphic.geometry);
      activeGeometryEdit.feature.geometry = activeGeometryEdit.graphic.geometry;
      activeGeometryEdit.feature.measurement = measurement;
      finishGeometryEditing(true);
      setTranslatedStatus("geometrySaved");
    } catch (error) {
      finishGeometryEditing(false);
      setTranslatedStatus("geometrySaveFailed", { error: error.message }, true);
    }
  } else if (event.state === "cancel") {
    finishGeometryEditing(false);
    setTranslatedStatus("geometryEditCanceled");
  }
}

function finishGeometryEditing(keepChanges) {
  if (!activeGeometryEdit) {
    return;
  }
  if (!keepChanges) {
    activeGeometryEdit.graphic.geometry = activeGeometryEdit.originalGeometry;
    activeGeometryEdit.feature.geometry = activeGeometryEdit.originalGeometry;
  }
  activeGeometryEdit = null;
  geometryEditActions.hidden = true;
  geometryEditHelpButton.hidden = true;
  createFeatureButton.disabled = appState.submissionComplete;
  respondentStepButton.disabled = appState.submissionComplete;
  viewFeaturesButton.disabled = false;
  renderFeaturesTable();
}

function formatMeasurement(value, precision) {
  if (!Number.isFinite(value)) {
    return "—";
  }
  return new Intl.NumberFormat(currentLanguage === "sv" ? "sv-SE" : "fi-FI", {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision
  }).format(value);
}

function calculateMeasurement(geometry) {
  const measurement = getMeasurementConfig();
  if (!measurement) {
    return null;
  }
  const operator = config.questionnaire.geometryType === "polygon"
    ? geodeticAreaOperator
    : geodeticLengthOperator;
  const value = operator.execute(geometry, { unit: measurement.unit });
  if (!Number.isFinite(value)) {
    throw new Error(text("measurementFailed", {
      measurement: measurement.label.toLowerCase()
    }));
  }
  return Math.abs(value);
}

async function submitResponse() {
  if (!config?.active) {
    setTranslatedStatus("questionnaireClosed", {}, true);
    return;
  }
  if (appState.submissionInProgress || appState.submissionComplete) {
    return;
  }
  if (appState.features.length === 0) {
    setTranslatedStatus("noSubmittableFeatures", {}, true);
    return;
  }
  if (config.questionnaire.networkOverview && !appState.networkOverview) {
    setTranslatedStatus("networkOverviewRequired", {}, true);
    return;
  }

  appState.submissionInProgress = true;
  submitResponseButton.disabled = true;
  submitResponseButton.textContent = text("sending");
  setTranslatedStatus("sendingFeatures", {
    count: formatFeatureCount(appState.features.length)
  });

  let applyEditsStarted = false;
  let successfulAddCount;
  const attemptedAddCount = appState.features.length;
  try {
    const layer = new FeatureLayer({ url: featureLayerUrl });
    await layer.load();

    const addFeatures = appState.features.map((feature) => {
      const attributes = {};
      [...config.questionnaire.respondent.fields, ...config.questionnaire.features.fields]
        .forEach((field) => {
          attributes[field.name] = feature.attributes[field.name];
        });
      config.questionnaire.networkOverview?.fields.forEach((field) => {
        attributes[field.name] = appState.networkOverview[field.name];
      });
      attributes[config.questionnaire.systemFields.responseId] = appState.responseId;
      return new Graphic({ geometry: feature.geometry, attributes });
    });

    applyEditsStarted = true;
    const result = await layer.applyEdits({ addFeatures });
    const addResults = result?.addFeatureResults;
    if (!Array.isArray(addResults) || addResults.length !== addFeatures.length) {
      throw new Error(text("incompleteArcGISResult"));
    }

    const successfulResults = addResults.filter(
      (item) => !item.error && (item.objectId != null || item.globalId != null)
    );
    successfulAddCount = successfulResults.length;
    const failures = addResults.filter(
      (item) => item.error || (item.objectId == null && item.globalId == null)
    );
    if (failures.length > 0) {
      const messages = failures
        .map((item) => item.error?.description || item.error?.message)
        .filter(Boolean);
      throw new Error(text("featureSaveFailed", {
        count: failures.length,
        details: messages.length ? ` ${messages.join(" ")}` : ""
      }));
    }

    appState.submissionComplete = true;
    submitResponseButton.hidden = true;
    createFeatureButton.hidden = true;
    viewFeaturesButton.hidden = true;
    digitizingHelpButton.hidden = true;
    digitizingSettingsButton.hidden = true;
    geometryEditHelpButton.hidden = true;
    createFeatureButton.disabled = true;
    respondentStepButton.disabled = true;
    viewFeaturesButton.disabled = true;
    digitizingHelpButton.disabled = true;
    digitizingSettingsButton.disabled = true;
    completeWorkflow();
    setTranslatedStatus("submissionComplete", {
      successful: successfulAddCount,
      attempted: attemptedAddCount
    });
    thankYouDialog.showModal();
  } catch (error) {
    if (applyEditsStarted) {
      appState.submissionComplete = true;
      submissionStepNote.textContent = text("submissionUncertain");
      submitResponseButton.hidden = true;
      createFeatureButton.disabled = true;
      respondentStepButton.disabled = true;
      networkStatusStepButton.disabled = true;
      setTranslatedStatus("submissionUncertainDetails", {
        confirmed: successfulAddCount == null
          ? ""
          : text("confirmedFeatures", {
              successful: successfulAddCount,
              attempted: attemptedAddCount
            }),
        error: error.message
      }, true);
    } else {
      submitResponseButton.disabled = false;
      submitResponseButton.textContent = text("retrySubmission");
      setTranslatedStatus("connectionFailed", { error: error.message }, true);
    }
  } finally {
    appState.submissionInProgress = false;
  }
}

function formIsComplete(form) {
  const fields = form === respondentForm
    ? config.questionnaire.respondent.fields
    : form === featureForm
      ? config.questionnaire.features.fields
      : config.questionnaire.networkOverview?.fields ?? [];
  const fieldsAreValid = fields.every((field) => fieldIsComplete(form, field));
  if (form !== networkStatusForm) {
    return fieldsAreValid;
  }
  const hasCompletionOption = fields.some((field) =>
    field.satisfiesCompletion &&
    String(getFieldValue(form, field) ?? "").trim().length > 0
  );
  const hasTextAnswer = fields.some((field) =>
    ["text", "textarea"].includes(field.type) &&
    String(getFieldValue(form, field) ?? "").trim().length > 0
  );
  return fieldsAreValid && (hasCompletionOption || hasTextAnswer);
}

function fieldIsComplete(container, field) {
  const controls = getFieldControls(container, field);
  if (controls.every((control) => control.disabled)) {
    return true;
  }
  const valuePresent = field.type === "multiselect"
    ? controls.some((control) => control.checked)
    : field.type === "number"
      ? controls[0].value !== ""
      : controls[0].value.trim().length > 0;
  return (!field.required || valuePresent) &&
    controls.every((control) => control.checkValidity());
}

function getFieldValue(input, field) {
  const controls = getFieldControls(input, field);
  if (controls.every((control) => control.disabled)) {
    return "";
  }
  if (field.type === "multiselect") {
    return controls.filter((control) => control.checked)
      .map((control) => control.value)
      .join(",");
  }
  const value = controls[0].value.trim();
  if (!value) {
    return field.type === "number" ? null : "";
  }
  if (field.type === "number") {
    return Number(value);
  }
  if (field.type === "select") {
    return field.options.find((option) => String(option.value) === value)?.value ?? value;
  }
  if (field.type === "date") {
    const timestamp = Date.parse(value);
    if (!Number.isFinite(timestamp)) {
      throw new Error(text("fieldDateInvalid", { field: field.label }));
    }
    return timestamp;
  }
  return value;
}

function fieldInputValue(value, field) {
  if (field.type === "date" && Number.isFinite(value)) {
    return new Date(value).toISOString().slice(0, 10);
  }
  if (field.type === "multiselect") {
    return String(value ?? "").split(",").filter(Boolean);
  }
  return value ?? "";
}

function setFieldInputValue(container, field, value) {
  const controls = getFieldControls(container, field);
  if (field.type === "multiselect") {
    const selectedValues = fieldInputValue(value, field);
    controls.forEach((control) => {
      control.checked = selectedValues.includes(control.value);
    });
    return;
  }
  controls[0].value = fieldInputValue(value, field);
}

function updateRespondentSubmitState() {
  respondentSubmitButton.disabled = !formIsComplete(respondentForm);
}

function openRespondentDialog() {
  const isEditing = appState.respondent !== null;
  config.questionnaire.respondent.fields.forEach((field) => {
    setFieldInputValue(respondentForm, field, appState.respondent?.[field.name]);
  });
  respondentIntro.textContent = isEditing
    ? config.questionnaire.respondent.editingDescription
    : config.questionnaire.respondent.description;
  respondentSubmitButton.textContent = isEditing
    ? config.questionnaire.buttons.saveRespondentEdit
    : config.questionnaire.buttons.saveRespondent;
  updateRespondentSubmitState();
  respondentDialog.showModal();
}

function updateFeatureSubmitState() {
  saveFeatureButton.disabled = !formIsComplete(featureForm);
}

function updateNetworkStatusSubmitState() {
  saveNetworkStatusButton.disabled = !config.questionnaire.networkOverview ||
    !formIsComplete(networkStatusForm);
}

function cancelNetworkStatusDialog() {
  networkStatusDialog.close();
  networkStatusForm.reset();
  networkStatusStep.classList.remove("workflow-step-item--active");
  if (appState.networkOverview) {
    activateNetworkStatusStep();
  } else {
    networkStatusStep.classList.add("workflow-step-item--ready");
    networkStatusStepButton.disabled = false;
    lockSubmissionStep();
  }
  setTranslatedStatus("networkOverviewCanceled");
}

function createUuid() {
  if (typeof crypto === "undefined" || typeof crypto.randomUUID !== "function") {
    throw new Error(text("uuidUnsupported"));
  }
  return crypto.randomUUID();
}

function startFeatureCreation() {
  createFeatureButton.disabled = true;
  cancelDrawingButton.hidden = false;
  setTranslatedStatus("digitizingStarted");
  try {
    sketchViewModel.create(config.questionnaire.geometryType);
  } catch (error) {
    cancelDrawingButton.hidden = true;
    createFeatureButton.disabled = false;
    setTranslatedStatus("digitizingStartFailed", { error: error.message }, true);
  }
}

function handleSketchEvent(event) {
  if (event.state === "start") {
    activeDraft = event.graphic;
    return;
  }

  if (event.state === "cancel") {
    if (event.graphic) {
      graphicsLayer.remove(event.graphic);
    }
    activeDraft = null;
    cancelDrawingButton.hidden = true;
    createFeatureButton.disabled = false;
    setTranslatedStatus("digitizingCanceled");
    return;
  }

  if (event.state !== "complete") {
    return;
  }

  const graphic = event.graphic;
  activeDraft = null;
  cancelDrawingButton.hidden = true;

  let validGeometry;
  try {
    validGeometry = isValidGeometry(graphic.geometry);
  } catch (error) {
    graphicsLayer.remove(graphic);
    createFeatureButton.disabled = false;
    setTranslatedStatus("geometryCheckFailed", { error: error.message }, true);
    return;
  }

  if (!validGeometry) {
    graphicsLayer.remove(graphic);
    createFeatureButton.disabled = false;
    setTranslatedStatus("invalidFeature", {}, true);
    return;
  }

  activeDraft = graphic;
  featureForm.reset();
  updateConditionalFields(featureForm, config.questionnaire.features.fields);
  updateFeatureSubmitState();
  featureDialog.showModal();
}

function isValidGeometry(geometry) {
  if (geometry?.type !== config.questionnaire.geometryType) {
    return false;
  }

  const wkid = geometry.spatialReference?.wkid;
  if (wkid !== 3857 && wkid !== 102100) {
    return false;
  }
  if (geometry.type === "point") {
    return Number.isFinite(geometry.x) && Number.isFinite(geometry.y);
  }
  if (geometry.type === "polyline") {
    const paths = geometry.paths ?? [];
    const vertices = paths.flat();
    return vertices.length >= 2 &&
      vertices.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)) &&
      new Set(vertices.map(([x, y]) => `${x},${y}`)).size >= 2;
  }
  if (geometry.type !== "polygon" || !geometry.rings?.length) {
    return false;
  }

  const ring = geometry.rings[0];
  if (ring.length < 4) {
    return false;
  }
  const openRing = ring.slice(0, -1);
  const distinctVertices = new Set(
    openRing.map(([x, y]) => `${x},${y}`)
  );
  const hasFiniteCoordinates = openRing.every(
    ([x, y]) => Number.isFinite(x) && Number.isFinite(y)
  );
  const doubledArea = openRing.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = openRing[(index + 1) % openRing.length];
    return sum + x * nextY - nextX * y;
  }, 0);
  const firstVertex = ring[0];
  const lastVertex = ring[ring.length - 1];
  return (
    firstVertex[0] === lastVertex[0] &&
    firstVertex[1] === lastVertex[1] &&
    distinctVertices.size >= 3 &&
    hasFiniteCoordinates &&
    (wkid === 3857 || wkid === 102100) &&
    simplifyOperator.isSimple(geometry) &&
    Math.abs(doubledArea) > 0
  );
}

function cancelFeatureDraft() {
  featureDialog.close();
  if (activeDraft) {
    graphicsLayer.remove(activeDraft);
    activeDraft = null;
  }
  createFeatureButton.disabled = false;
  setTranslatedStatus("featureCreationCanceled");
}

createFeatureButton.addEventListener("click", () => {
  if (!appState.respondent) {
    openRespondentDialog();
    return;
  }
  startFeatureCreation();
});

respondentStepButton.addEventListener("click", openRespondentDialog);
networkStatusStepButton.addEventListener("click", openNetworkStatusDialog);
submitResponseButton.addEventListener("click", submitResponse);

cancelDrawingButton.addEventListener("click", () => sketchViewModel.cancel());

respondentForm.addEventListener("input", updateRespondentSubmitState);
respondentForm.addEventListener("change", updateRespondentSubmitState);
respondentForm.addEventListener("submit", (event) => {
  event.preventDefault();
  updateRespondentSubmitState();
  if (respondentSubmitButton.disabled) {
    return;
  }

  const isEditing = appState.respondent !== null;

  try {
    const responseId = isEditing ? appState.responseId : createUuid();
    const respondent = Object.fromEntries(
      config.questionnaire.respondent.fields.map((field) => [
        field.name,
        getFieldValue(respondentForm, field)
      ])
    );
    appState.respondent = respondent;
    if (!isEditing) {
      appState.responseId = responseId;
    } else {
      appState.features.forEach((feature) => {
        Object.assign(feature.attributes, respondent);
        feature.attributes[config.questionnaire.systemFields.responseId] = appState.responseId;
        const graphic = graphicsLayer.graphics.find(
          (candidate) =>
            candidate.attributes?.[config.questionnaire.systemFields.localId] === feature.id
        );
        if (graphic) {
          graphic.attributes = {
            ...graphic.attributes,
            ...respondent,
            [config.questionnaire.systemFields.responseId]: appState.responseId
          };
        }
      });
    }
    respondentDialog.close();
    if (isEditing) {
      setTranslatedStatus("respondentUpdated");
    } else {
      activateFeatureStep();
      activateNetworkStatusStep();
      setTranslatedStatus("respondentSaved", {
        featureAction: config.questionnaire.featureActionLabel
      });
    }
  } catch (error) {
    setStatus(error.message, true);
  }
});

document.querySelectorAll("[data-close-dialog]").forEach((button) => {
  button.addEventListener("click", () => {
    respondentForm.reset();
    respondentDialog.close();
  });
});

respondentDialog.addEventListener("cancel", () => {
  setTranslatedStatus("respondentInputCanceled");
});

networkStatusForm.addEventListener("input", updateNetworkStatusSubmitState);
networkStatusForm.addEventListener("change", updateNetworkStatusSubmitState);
networkStatusForm.addEventListener("submit", (event) => {
  event.preventDefault();
  updateNetworkStatusSubmitState();
  if (saveNetworkStatusButton.disabled) {
    return;
  }

  appState.networkOverview = Object.fromEntries(
    config.questionnaire.networkOverview.fields.map((field) => [
      field.name,
      getFieldValue(networkStatusForm, field)
    ])
  );
  networkStatusDialog.close();
  activateNetworkStatusStep();
  setTranslatedStatus("networkOverviewSaved");
});

document.querySelector("#cancel-network-status-button")
  .addEventListener("click", cancelNetworkStatusDialog);
networkStatusDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  cancelNetworkStatusDialog();
});

featureForm.addEventListener("input", () => {
  updateConditionalFields(featureForm, config.questionnaire.features.fields);
  updateFeatureSubmitState();
});
featureForm.addEventListener("change", () => {
  updateConditionalFields(featureForm, config.questionnaire.features.fields);
  updateFeatureSubmitState();
});
featureForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  updateFeatureSubmitState();
  if (saveFeatureButton.disabled || !activeDraft) {
    return;
  }

  saveFeatureButton.disabled = true;
  try {
    const measurement = calculateMeasurement(activeDraft.geometry);
    const featureValues = Object.fromEntries(
      config.questionnaire.features.fields.map((field) => [
        field.name,
        getFieldValue(featureForm, field)
      ])
    );
    const attributes = {
      [config.questionnaire.systemFields.localId]: createUuid(),
      ...appState.respondent,
      ...featureValues,
      [config.questionnaire.systemFields.responseId]: appState.responseId
    };

    activeDraft.attributes = attributes;
    appState.features.push({
      id: attributes[config.questionnaire.systemFields.localId],
      geometry: activeDraft.geometry,
      measurement,
      attributes
    });
    if (config.questionnaire.networkOverview) {
      activateNetworkStatusStep();
    } else {
      activateSubmissionStep();
    }
    if (appState.features.length === 1) {
      viewFeaturesButton.hidden = false;
    }
    activeDraft = null;
    featureDialog.close();
    createFeatureButton.disabled = false;
    setTranslatedStatus("featureSaved", {
      count: formatFeatureCount(appState.features.length)
    });
  } catch (error) {
    setStatus(error.message, true);
    updateFeatureSubmitState();
  }
});

featuresTableBody.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) {
    return;
  }
  if (button.dataset.action === "edit-field") {
    startFieldEditing(button);
  } else if (button.dataset.action === "save-field") {
    saveFieldEditing(button);
  } else if (button.dataset.action === "cancel-field") {
    renderFeaturesTable();
  } else if (button.dataset.action === "edit-geometry") {
    startGeometryEditing(button.dataset.featureId);
  } else if (button.dataset.action === "delete-feature") {
    deleteFeature(button.dataset.featureId);
  }
});

document.querySelector("#cancel-feature-button").addEventListener("click", cancelFeatureDraft);
featureDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  cancelFeatureDraft();
});

viewFeaturesButton.addEventListener("click", () => {
  renderFeaturesTable();
  featuresTableDialog.showModal();
});

digitizingHelpButton.addEventListener("click", () => {
  digitizingHelpDialog.showModal();
});

digitizingSettingsButton.addEventListener("click", () => {
  snappingEnabledCheckbox.checked = snappingSettings.enabled;
  renderSnappingSourceOptions();
  digitizingSettingsDialog.showModal();
});

snappingEnabledCheckbox.addEventListener("change", () => {
  snappingSettings.enabled = snappingEnabledCheckbox.checked;
  if (snappingSettings.enabled) {
    snappingSettings.responseLayerEnabled = true;
  } else {
    snappingSettings.responseLayerEnabled = false;
    backgroundLayerStates.forEach((layerState) => {
      layerState.snappingEnabled = false;
    });
  }
  renderSnappingSourceOptions();
});

geometryEditHelpButton.addEventListener("click", () => {
  geometryEditHelpDialog.showModal();
});

document.querySelector("#close-features-table-button").addEventListener("click", () => {
  featuresTableDialog.close();
});

saveGeometryEditButton.addEventListener("click", () => {
  if (!activeGeometryEdit) {
    return;
  }
  try {
    sketchViewModel.complete();
  } catch (error) {
    setTranslatedStatus("geometryChangeSaveFailed", { error: error.message }, true);
  }
});

cancelGeometryEditButton.addEventListener("click", () => {
  if (activeGeometryEdit) {
    sketchViewModel.cancel();
    finishGeometryEditing(false);
    setTranslatedStatus("geometryEditCanceled");
  }
});

document.querySelector("#close-digitizing-help-button").addEventListener("click", () => {
  digitizingHelpDialog.close();
});

document.querySelector("#close-digitizing-settings-button").addEventListener("click", () => {
  digitizingSettingsDialog.close();
});

document.querySelector("#close-geometry-edit-help-button").addEventListener("click", () => {
  geometryEditHelpDialog.close();
});

document.querySelector("#close-questionnaire-button").addEventListener("click", () => {
  thankYouDialog.close();
});

languageSwitcher.addEventListener("click", (event) => {
  const button = event.target.closest("[data-language]");
  if (!button) {
    return;
  }
  setLanguage(button.dataset.language);
});

startApp().catch((error) => {
  console.error("Sovelluksen käynnistys epäonnistui:", error);
  setTranslatedStatus("startupFailed", { error: error.message }, true);
});
