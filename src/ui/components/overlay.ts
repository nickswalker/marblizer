import {t} from "../../i18n.js";
import {css, CSSResultGroup, html, LitElement, TemplateResult} from "lit";
import {onDialogDismiss} from "../dialog.js";

// Base class for the app's modal overlays (help, keyboard shortcuts,
// notifications). Provides the scrim, a centered pane, a close button, and the
// usual dismiss affordances (click the scrim or press Escape). Subclasses fill
// in a heading and the body content.
//
// Theme colors come from CSS custom properties defined on :root in style.css;
// custom properties pierce the shadow boundary, so the overlays stay in sync
// with the rest of the UI without duplicating the palette.
export default abstract class Overlay extends LitElement {
    static properties = {
        open: {type: Boolean, reflect: true},
    };

    open = false;

    static styles: CSSResultGroup = css`
        dialog::backdrop {
            background-color: var(--color-overlay-scrim, rgba(0, 0, 0, 0.4));
            backdrop-filter: var(--overlay-backdrop-filter, blur(6px));
            -webkit-backdrop-filter: var(--overlay-backdrop-filter, blur(6px));
        }

        .pane[open] {
            display: flex;
        }

        .pane {
            padding: 0;
            border: 0;
            flex-direction: column;
            box-sizing: border-box;
            width: 80%;
            max-width: 720px;
            max-height: 85dvh;
            overflow: hidden;
            background-color: var(--color-pane-bg, rgba(30, 30, 30, 0.85));
            color: var(--color-pane-text, #eeeeee);
            backdrop-filter: var(--pane-backdrop-filter, blur(14px) saturate(135%));
            -webkit-backdrop-filter: var(--pane-backdrop-filter, blur(14px) saturate(135%));
            border-radius: var(--radius, 4px);
            box-shadow: 0 12px 40px rgba(0, 0, 0, 0.45);
            font-family: var(--font-ui, sans-serif);
            line-height: 1.5;
        }

        /* Only the body scrolls, so the heading and close button stay put. */
        header {
            flex: none;
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            padding: 16px var(--space-md, 12px) 0 calc(var(--space-lg, 24px) + 4px);
        }

        .body {
            min-height: 0;
            overflow-y: auto;
            overscroll-behavior: contain;
            scrollbar-gutter: stable;
            padding: 0 calc(var(--space-lg, 24px) + 4px) var(--space-lg, 24px);
        }

        .close {
            flex: none;
            box-sizing: border-box;
            width: 40px;
            height: 40px;
            padding: 8px;
            background: none;
            border: none;
            color: inherit;
            cursor: pointer;
            opacity: 0.7;
        }

        @media (hover: hover) {
            .close:hover { opacity: 1; }
        }

        @media (prefers-reduced-motion: no-preference) {
            .pane {
                transition: opacity 120ms ease, translate 120ms ease;
            }

            @starting-style {
                .pane[open] { opacity: 0; translate: 0 6px; }
            }
        }

        h1 {
            margin: 4px 0 var(--space-md, 12px);
            font-size: 1.6em;
            line-height: 1.2;
        }

        /* iPhone-size viewports: the 80%-width/20vh-margin sizing above
           wastes too much screen on a small phone. Match the toolbar's
           narrow-layout breakpoint and shrink the margin around the pane
           to a fixed ~12px instead of a viewport-relative fraction. */
        @media (max-width: 700px) {
            .pane {
                width: calc(100% - 24px);
                max-width: none;
                max-height: calc(100dvh - 24px);
            }
        }
    `;

    private get dialog() {
        return this.renderRoot.querySelector("dialog")!;
    }

    protected firstUpdated() {
        onDialogDismiss(this.dialog, () => this.hide());
    }

    async show() {
        this.requestUpdate();
        this.open = true;
        await this.updateComplete;
        if (this.open && this.isConnected) this.dialog.showModal();
    }

    hide() {
        if (!this.open) {
            return;
        }
        this.open = false;
        this.dialog.close();
        this.willDismiss();
        this.dispatchEvent(new CustomEvent("dismiss"));
    }

    // Hook for subclasses; called once when the overlay is dismissed.
    protected willDismiss() {
    }

    protected abstract heading(): string;

    protected abstract content(): TemplateResult;

    render() {
        return html`
            <dialog class="pane" aria-labelledby="heading">
                <header>
                    <h1 id="heading">${this.heading()}</h1>
                    <button type="button" class="close" aria-label=${t("Close")} title=${t("Close")} @click=${() => this.hide()}><marbling-icon name="close"></marbling-icon></button>
                </header>
                <div class="body">${this.content()}</div>
            </dialog>
        `;
    }
}
