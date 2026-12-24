// Backdrop events target the dialog itself. Only dismiss when the whole
// gesture was outside, so dragging a selection out of the pane is safe.
export function onDialogDismiss(dialog: HTMLDialogElement, dismiss: () => void) {
    let startedOutside = false;
    function outside(event: MouseEvent) {
        if (event.target !== dialog) return false;
        const {left, right, top, bottom} = dialog.getBoundingClientRect();
        return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
    }
    dialog.addEventListener("pointerdown", event => {
        startedOutside = outside(event);
    });
    dialog.addEventListener("click", event => {
        if (startedOutside && outside(event)) dismiss();
        startedOutside = false;
    });
    dialog.addEventListener("cancel", event => {
        event.preventDefault();
        dismiss();
    });
}
