// Source for solve-codemirror.js. Rebuild with `npm run build:editor` after changing this file.
import { EditorState, StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, keymap, lineNumbers } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { HighlightStyle, bracketMatching, indentOnInput, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { python } from "@codemirror/lang-python";
import { tags } from "@lezer/highlight";

// The selection is painted behind the text and its line, so everything above it must let it show through.
const mix = (color, percent) => `color-mix(in srgb, var(--${color}) ${percent}%, transparent)`;

// Every color is a CSS variable, so a theme only has to change those.
const theme = EditorView.theme({
  "&": { height: "100%", color: "var(--ink)", backgroundColor: "transparent" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", lineHeight: "1.6" },
  ".cm-gutters": { color: "var(--muted)", backgroundColor: "transparent", border: "none" },
  ".cm-lineNumbers .cm-gutterElement": { minWidth: "40px", padding: "0 14px 0 8px" },
  ".cm-content": { caretColor: "var(--ink)", padding: "10px 0" },
  ".cm-cursor": { borderLeftColor: "var(--ink)" },
  ".cm-activeLine": { backgroundColor: mix("ink", 5) },
  "&.has-selection .cm-activeLine:not(.cm-stepLine)": { backgroundColor: "transparent" },
  ".cm-activeLine.cm-stepLine, .cm-stepLine": { backgroundColor: "var(--tint-accent)", boxShadow: "inset 3px 0 0 var(--accent)" },
  ".cm-activeLineGutter": { color: "var(--ink)", backgroundColor: "transparent" },
  ".cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": { backgroundColor: mix("accent", 20) },
  // Other places with a selected word get an outline, so they don't look selected too. Copies of longer code get nothing.
  ".cm-selectionMatch": { backgroundColor: "transparent" },
  "&.has-word .cm-selectionMatch": { borderRadius: "2px", boxShadow: `inset 0 0 0 1px ${mix("ink", 30)}` },
  ".cm-searchMatch": { backgroundColor: mix("accent", 14), borderRadius: "2px" },
  ".cm-searchMatch.cm-searchMatch-selected": { backgroundColor: mix("accent", 20) },
  "&.cm-focused .cm-matchingBracket": { backgroundColor: "var(--tint-accent)" },
  ".cm-panels": { color: "var(--ink)", backgroundColor: "var(--surface-subtle)" },
  ".cm-textfield, .cm-button": { color: "inherit", background: "var(--panel-strong)", borderColor: "var(--line)" },
});

const colors = HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword, tags.modifier], color: "var(--code-keyword)" },
  { tag: [tags.string, tags.special(tags.string)], color: "var(--code-string)" },
  { tag: [tags.number, tags.bool, tags.null], color: "var(--code-number)" },
  { tag: [tags.function(tags.variableName), tags.function(tags.definition(tags.variableName)), tags.function(tags.propertyName)], color: "var(--code-function)" },
  { tag: [tags.className, tags.definition(tags.className), tags.typeName], color: "var(--code-type)" },
  { tag: tags.comment, color: "var(--code-comment)", fontStyle: "italic" },
]);

// The line the debugger is at. 0 means none.
const setStepLine = StateEffect.define();
const stepLine = StateField.define({
  create: () => Decoration.none,
  update(marks, transaction) {
    for (const effect of transaction.effects) {
      if (!effect.is(setStepLine)) continue;
      const line = effect.value;
      return line >= 1 && line <= transaction.state.doc.lines
        ? Decoration.set([Decoration.line({ class: "cm-stepLine" }).range(transaction.state.doc.line(line).from)]) : Decoration.none;
    }
    return marks.map(transaction.changes);
  },
  provide: (field) => EditorView.decorations.from(field),
});

function selectionClass({ doc, selection: { main } }) {
  if (main.empty) return {};
  const isWord = main.to - main.from <= 100 && /^\w+$/.test(doc.sliceString(main.from, main.to));
  return { class: isWord ? "has-selection has-word" : "has-selection" };
}

// No autocomplete on purpose: an interview editor usually has none.
export function createEditor({ parent, root, doc, label, onChange, onRun, onSubmit }) {
  const view = new EditorView({
    parent, root,
    state: EditorState.create({
      doc,
      extensions: [
        lineNumbers(), highlightActiveLineGutter(), highlightSpecialChars(), history(), drawSelection(),
        indentOnInput(), indentUnit.of("    "), EditorState.tabSize.of(4), bracketMatching(), closeBrackets(),
        highlightActiveLine(), highlightSelectionMatches({ wholeWords: true }),
        EditorView.editorAttributes.compute(["selection"], selectionClass),
        python(), stepLine, theme, syntaxHighlighting(colors),
        keymap.of([
          { key: "Mod-'", run: () => { onRun(); return true; } },
          { key: "Mod-Enter", run: () => { onSubmit(); return true; } },
          ...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, indentWithTab,
        ]),
        EditorView.contentAttributes.of({ "aria-label": label }),
        EditorView.updateListener.of((update) => { if (update.docChanged) onChange(update.state.doc.toString()); }),
      ],
    }),
  });
  return {
    getCode: () => view.state.doc.toString(),
    setCode: (code) => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: code } }),
    showLine(line) {
      const effects = [setStepLine.of(line)];
      if (line >= 1 && line <= view.state.doc.lines) effects.push(EditorView.scrollIntoView(view.state.doc.line(line).from, { y: "nearest", yMargin: 60 }));
      view.dispatch({ effects });
    },
    focus: () => view.focus(),
    destroy: () => view.destroy(),
  };
}
