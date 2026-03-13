import { findWidgetByName } from "./node_options/common/utils.js";
import { RgthreeModelInfoDialog, MODEL_INFO_SERVICE } from "./rgthree_util/dialog_info.js";
import { rgthreeApi } from "./rgthree_util/rgthree_api.js";

export const ED_COMBO_NODES = {
    "Efficient Loader 💬ED": "checkpoints",
    "LoRA Stacker 💬ED": "loras",
    "Embedding Stacker 💬ED": "embeddings",
};

export const COMBO_WIDGET_NAMES = {
    checkpoints: "ckpt_name",
    loras: "lora_name",
    embeddings: "embedding_",
};

async function getModelList(modelType, modelOptions) {
    let modelList = [];

    if (modelType === "loras") {
        modelList = await rgthreeApi.getLoras(true).then((list) => list.map((item) => item.file));
        return modelList.length > 0 ? ["None", ...modelList] : modelOptions?.values ?? [];
    }

    if (modelType === "checkpoints") {
        modelList = await rgthreeApi.getCheckpoints(true).then((list) => list.map((item) => item.file));
        return modelList.length > 0 ? ["🔌 ext model input", ...modelList] : modelOptions?.values ?? [];
    }

    if (modelType === "embeddings") {
        modelList = await rgthreeApi.getEmbeddings(true).then((list) => list.map((item) => item.file));
        return modelList.length > 0 ? ["None", ...modelList] : modelOptions?.values ?? [];
    }

    return modelOptions?.values ?? [];
}

function buildPromptMessage(modelType, items) {
    const previewCount = Math.min(items.length, 30);
    const preview = items.slice(0, previewCount).map((item, index) => `${index + 1}. ${item}`).join("\n");
    return [
        `[ED] ${modelType} chooser`,
        "Enter a number or exact value.",
        preview,
        items.length > previewCount ? `...and ${items.length - previewCount} more` : "",
    ].filter(Boolean).join("\n");
}

function resolvePromptSelection(input, items) {
    if (!input) {
        return null;
    }

    const trimmed = input.trim();
    const byIndex = Number(trimmed);
    if (Number.isInteger(byIndex) && byIndex >= 1 && byIndex <= items.length) {
        return items[byIndex - 1];
    }

    return items.find((item) => item === trimmed) ?? null;
}

export async function showLoraChooser(_event, modelType, callback, _parentMenu, modelOptions, currentValue = "") {
    const items = await getModelList(modelType, modelOptions);
    if (!items.length) {
        return;
    }

    const selection = window.prompt(buildPromptMessage(modelType, items), currentValue);
    const value = resolvePromptSelection(selection, items);
    if (value != null) {
        callback?.(value);
    }
}

function getComboDisplayName(widget) {
    if (widget.name.includes("lora_name")) {
        return widget.name.replace("lora_name", "lora");
    }
    if (widget.name.includes("positive_embedding_")) {
        return widget.name.replace("positive_embedding_", "pos_emb_");
    }
    if (widget.name.includes("negative_embedding_")) {
        return widget.name.replace("negative_embedding_", "neg_emb_");
    }
    return widget.name;
}

function getToggleWidget(node, widget) {
    return findWidgetByName(node, `${widget.name}_toggle`);
}

export function isEdManagedCombo(widget) {
    return !!widget?.__ed_combo_modelType;
}

export function resetEdManagedCombo(node, widget) {
    if (!isEdManagedCombo(widget)) {
        return;
    }

    const toggleWidget = getToggleWidget(node, widget);
    if (toggleWidget) {
        toggleWidget.value = true;
    }
}

function attachComboHelpers(node, widget, modelType) {
    if (isEdManagedCombo(widget)) {
        return widget;
    }

    widget.__ed_combo_modelType = modelType;
    widget.__ed_combo_displayName = getComboDisplayName(widget);

    widget.ed_getLoraInfo = (force = false) => {
        if (!widget.value || widget.value === "None" || widget.value === "🔌 ext model input") {
            return Promise.resolve(null);
        }
        return MODEL_INFO_SERVICE(modelType).getInfo(widget.value, force, true);
    };

    widget.ed_showInfoDialog = () => {
        if (!widget.value || widget.value === "None" || widget.value === "🔌 ext model input") {
            return null;
        }
        const dialog = new RgthreeModelInfoDialog(widget.value, modelType).show();
        dialog.addEventListener("close", (event) => {
            if (event.detail?.dirty) {
                widget.ed_getLoraInfo(true);
            }
        });
        return dialog;
    };

    widget.ed_chooseValue = async () => {
        await showLoraChooser(null, modelType, (value) => {
            widget.value = value;
            node.setDirtyCanvas?.(true, true);
        }, null, widget.options, widget.value);
    };

    return widget;
}

export function edComboWidget_Init(node) {
    const modelType = ED_COMBO_NODES[node.comfyClass];
    if (!modelType) {
        return;
    }

    for (const widget of node.widgets ?? []) {
        if (widget.name.includes(COMBO_WIDGET_NAMES[modelType])) {
            attachComboHelpers(node, widget, modelType);
        }
    }
}
