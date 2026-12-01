"use client";

import { registerOverlayPortal, useGetPuck } from "@puckeditor/core";
import type { FormField } from "@/lib/page/form";
import { FormBlock } from "./form-block";
import { updateBlockProps } from "./update-block";

// The Formulär block in the editor: a field's name and hint are clicked
// and typed right on the page. Kept apart from FormBlock so the published
// site doesn't load the editor's code.

export function EditableFormBlock(props: Parameters<typeof FormBlock>[0]) {
  const getPuck = useGetPuck();
  const { formId, fields } = props;
  return (
    <FormBlock
      {...props}
      // Puck's blocks don't take clicks or focus inside them; this lets the
      // texts do, without starting to drag the block.
      registerEditable={(element) => {
        if (!element) return;
        const cleanup = registerOverlayPortal(element, { disableDrag: true });
        // Typing in a text selects the form too, so its settings show.
        const select = () => {
          const selector = getPuck().getSelectorForId(formId);
          const current = getPuck().appState.ui.itemSelector;
          if (selector && (current?.index !== selector.index || current?.zone !== selector.zone)) {
            getPuck().dispatch({ type: "setUi", ui: { itemSelector: selector } });
          }
        };
        // The click stops here, like on Puck's own texts: on its way up, the
        // canvas would take it as a click beside the block and deselect it.
        const onClick = (event: MouseEvent) => {
          event.stopPropagation();
          select();
        };
        element.addEventListener("focus", select);
        element.addEventListener("click", onClick);
        return () => {
          element.removeEventListener("focus", select);
          element.removeEventListener("click", onClick);
          cleanup?.();
        };
      }}
      onEditField={(index, patch) => {
        // The latest fields, in case the menu changed them meanwhile.
        const current = getPuck().getItemById(formId)?.props.fields as FormField[] | undefined;
        const list = Array.isArray(current) ? current : fields;
        updateBlockProps(getPuck(), formId, { fields: list.map((f, i) => (i === index ? { ...f, ...patch } : f)) });
      }}
    />
  );
}
