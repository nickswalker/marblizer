import {Tool} from "./tools.js";

export enum KeyboardShortcut {
    Plus = 0,
    Minus = 1,
    S = 2,
    R = 3,
    D = 4,
    L = 5,
    C = 6,
    W = 7,
    V = 8,
    F = 9,
    B = 10,
    Q = 11,
    QuestionMark = 12,
    Up = 13,
    Right = 14,
    Down = 15,
    Left = 16,
    BracketLeft = 17,
    BracketRight = 18,
    Undo = 19,
    Redo = 20,
    X = 21,
    ToggleFullscreen = 22,
    G = 23,
    P = 24
}

export const keyMapping: { [key: string]: KeyboardShortcut } = {
    "=": KeyboardShortcut.Plus,
    "-": KeyboardShortcut.Minus,
    "s": KeyboardShortcut.S,
    "r": KeyboardShortcut.R,
    "d": KeyboardShortcut.D,
    "l": KeyboardShortcut.L,
    "c": KeyboardShortcut.C,
    "w": KeyboardShortcut.W,
    "x": KeyboardShortcut.X,
    "p": KeyboardShortcut.P,
    "v": KeyboardShortcut.V,
    "f": KeyboardShortcut.F,
    "g": KeyboardShortcut.G,
    "b": KeyboardShortcut.B,
    "?": KeyboardShortcut.QuestionMark,
    "[": KeyboardShortcut.BracketLeft,
    "]": KeyboardShortcut.BracketRight,
    "ArrowRight": KeyboardShortcut.Right,
    "ArrowLeft": KeyboardShortcut.Left,
    "ArrowDown": KeyboardShortcut.Down,
    "ArrowUp": KeyboardShortcut.Up,
};

// Single source of truth for the key that activates each tool. Used both to
// wire up the keyboard handler and to label the tool buttons' tooltips and the
// help/shortcut overlays. Tools absent from this map have no keyboard shortcut.
export const toolKeys: { [tool: number]: string } = {
    [Tool.Drop]: "d",
    [Tool.Spatter]: "x",
    [Tool.TineLine]: "l",
    [Tool.CircularTine]: "c",
    [Tool.WavyLine]: "w",
    [Tool.Stylus]: "p",
    [Tool.Vortex]: "v",
};

export const keyDownOnly = new Set([
    "ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "F11"
]);

export interface MarblingKeyboardUIDelegate {
    didPressShortcut(shortcut: KeyboardShortcut): void
}

export default class MarblingKeyboardUI {
    keyboardDelegate!: MarblingKeyboardUIDelegate;
    acceptingNewKeys: boolean = true;
    shiftDown: boolean = false;
    controlDown: boolean = false;
    altDown: boolean = false;
    metaDown: boolean = false;

    constructor() {
        window.addEventListener("keypress", this.keyWasPressed.bind(this));
        window.addEventListener("keydown", this.keyDown.bind(this));
        window.addEventListener("keyup", this.keyUp.bind(this));

    }

    private handlesShortcuts(event: KeyboardEvent) {
        // The help dialog lives in a shadow root, so inspect the full path.
        return this.acceptingNewKeys && !event.defaultPrevented &&
            !event.composedPath().some(node => node instanceof HTMLDialogElement && node.open);
    }

    keyWasPressed(event: KeyboardEvent) {
        if (!this.handlesShortcuts(event)) {
            return;
        }
        const shortcut = keyMapping[event.key];
        this.keyboardDelegate.didPressShortcut(shortcut);

    }

    private keyDown(e: KeyboardEvent) {
        this.shiftDown = e.shiftKey;
        this.controlDown = e.ctrlKey;
        this.altDown = e.altKey;
        this.metaDown = e.metaKey;

        if (!this.handlesShortcuts(e)) return;

        const commandDown = this.controlDown || this.metaDown;
        const key = e.key.toLowerCase();

        if (commandDown && key === "s") {
            e.preventDefault();
            this.keyboardDelegate.didPressShortcut(KeyboardShortcut.S);
            return false;
        } else if (commandDown && key === "z") {
            e.preventDefault();
            this.keyboardDelegate.didPressShortcut(this.shiftDown ? KeyboardShortcut.Redo : KeyboardShortcut.Undo);
            return false;
        } else if (commandDown && key === "y") {
            e.preventDefault();
            this.keyboardDelegate.didPressShortcut(KeyboardShortcut.Redo);
            return false;
        } else if (keyDownOnly.has(e.key)) {
            e.preventDefault();
            const shortcut = keyMapping[e.key];
            if (e.key === "F11") {
                this.keyboardDelegate.didPressShortcut(KeyboardShortcut.ToggleFullscreen);
            } else {
                this.keyboardDelegate.didPressShortcut(shortcut);
            }
        }
    }

    private keyUp(e: KeyboardEvent) {
        this.shiftDown = e.shiftKey;
        this.controlDown = e.ctrlKey;
        this.altDown = e.altKey;
        this.metaDown = e.metaKey;
    }


}
