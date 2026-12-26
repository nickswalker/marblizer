import {t, onLanguageChange} from "../../i18n.js";
import {MarblingRendererDelegate, MarblingUIDelegate} from "../ui.js";

export enum UICommand {
    Save,
    Files,
    ShowField,
    ShowScriptEditor,
    ShowHelp,
    Reset,
    Undo,
    Redo,
    ToggleFullscreen
}

export default class ControlsPane {
    container: HTMLElement;
    optionToButtonMapping: { [key: number]: HTMLElement };
    delegate!: MarblingRendererDelegate;
    uiDelegate!: MarblingUIDelegate;

    constructor(container: HTMLElement) {
        this.container = container;
        const saveButton = <HTMLElement>container.querySelector(".save-image")!;
        const filesButton = <HTMLElement>container.querySelector(".files")!;
        const showFieldButton = <HTMLElement>container.querySelector(".show-field")!;
        const showScriptEditor = <HTMLElement>container.querySelector(".show-script-editor")!;
        const undoButton = <HTMLElement>container.querySelector(".undo")!;
        const redoButton = <HTMLElement>container.querySelector(".redo")!;
        const fullscreenButton = <HTMLElement>container.querySelector(".fullscreen")!;
        const helpButton = <HTMLElement>container.querySelector(".help")!;
        const resetButton = <HTMLElement>container.querySelector(".reset")!;
        this.optionToButtonMapping = {};
        this.optionToButtonMapping[UICommand.Save] = saveButton;
        this.optionToButtonMapping[UICommand.Files] = filesButton;
        this.optionToButtonMapping[UICommand.ShowField] = showFieldButton;
        this.optionToButtonMapping[UICommand.ShowScriptEditor] = showScriptEditor;
        this.optionToButtonMapping[UICommand.Undo] = undoButton;
        this.optionToButtonMapping[UICommand.Redo] = redoButton;
        this.optionToButtonMapping[UICommand.ToggleFullscreen] = fullscreenButton;
        this.optionToButtonMapping[UICommand.ShowHelp] = helpButton;
        this.optionToButtonMapping[UICommand.Reset] = resetButton;

        const isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;
        onLanguageChange(() => {
            undoButton.title = t("Undo") + (isMac ? " (⌘Z)" : " (Ctrl+Z)");
            redoButton.title = t("Redo") + (isMac ? " (⇧⌘Z)" : " (Ctrl+Shift+Z)");
        });

        for (const key in this.optionToButtonMapping) {
            this.optionToButtonMapping[key].onclick = () => this.uiDelegate.applyCommand(Number(key));
        }
        this.setHistoryState(false, false);
    }

    setHistoryState(canUndo: boolean, canRedo: boolean) {
        const undoButton = this.optionToButtonMapping[UICommand.Undo] as HTMLButtonElement;
        const redoButton = this.optionToButtonMapping[UICommand.Redo] as HTMLButtonElement;
        undoButton.disabled = !canUndo;
        redoButton.disabled = !canRedo;
    }

    toggleField() {
        const button = this.optionToButtonMapping[UICommand.ShowField];
        button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true"));
    }
}
