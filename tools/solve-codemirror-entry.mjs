// Source for solve-codemirror.js. Rebuild with `npm run build:editor` after changing this file.
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, keymap, lineNumbers } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { StreamLanguage, bracketMatching, defaultHighlightStyle, indentOnInput, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { oneDarkHighlightStyle } from "@codemirror/theme-one-dark";
import { python } from "@codemirror/lang-python";
import { java } from "@codemirror/lang-java";
import { cpp } from "@codemirror/lang-cpp";
import { javascript } from "@codemirror/lang-javascript";
import { go } from "@codemirror/lang-go";
import { rust } from "@codemirror/lang-rust";
import { csharp, kotlin, scala } from "@codemirror/legacy-modes/mode/clike";
import { ruby } from "@codemirror/legacy-modes/mode/ruby";
import { swift } from "@codemirror/legacy-modes/mode/swift";

const languages = {
  python3: python, python, java, cpp, c: cpp, golang: go, rust, javascript,
  typescript: () => javascript({ typescript: true }),
  csharp: () => StreamLanguage.define(csharp), kotlin: () => StreamLanguage.define(kotlin),
  scala: () => StreamLanguage.define(scala), ruby: () => StreamLanguage.define(ruby),
  swift: () => StreamLanguage.define(swift),
};

// No autocomplete on purpose: an interview editor usually has none.
export function createEditor({ parent, root, doc, language, dark, label, onChange, onRun, onSubmit }) {
  const languageSlot = new Compartment();
  const themeSlot = new Compartment();
  const languageFor = (name) => (languages[name] ? languages[name]() : []);
  const themeFor = (isDark) => [
    EditorView.theme({
      "&": { height: "100%", color: "inherit", backgroundColor: "transparent" },
      "&.cm-focused": { outline: "none" },
      ".cm-scroller": { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", lineHeight: "1.55" },
      ".cm-gutters": { color: "var(--muted)", backgroundColor: "transparent", border: "none" },
      ".cm-content": { caretColor: "var(--ink)" },
      ".cm-cursor": { borderLeftColor: "var(--ink)" },
      ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "var(--tint-accent)" },
    }, { dark: isDark }),
    syntaxHighlighting(isDark ? oneDarkHighlightStyle : defaultHighlightStyle),
  ];
  const view = new EditorView({
    parent, root,
    state: EditorState.create({
      doc,
      extensions: [
        lineNumbers(), highlightActiveLineGutter(), highlightSpecialChars(), history(), drawSelection(),
        indentOnInput(), indentUnit.of("    "), EditorState.tabSize.of(4), bracketMatching(), closeBrackets(),
        highlightActiveLine(), highlightSelectionMatches(),
        keymap.of([
          { key: "Mod-'", run: () => { onRun(); return true; } },
          { key: "Mod-Enter", run: () => { onSubmit(); return true; } },
          ...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, indentWithTab,
        ]),
        EditorView.contentAttributes.of({ "aria-label": label }),
        EditorView.updateListener.of((update) => { if (update.docChanged) onChange(update.state.doc.toString()); }),
        languageSlot.of(languageFor(language)),
        themeSlot.of(themeFor(dark)),
      ],
    }),
  });
  return {
    getCode: () => view.state.doc.toString(),
    setCode(code, name) {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: code },
        effects: languageSlot.reconfigure(languageFor(name)),
      });
    },
    setDark: (isDark) => view.dispatch({ effects: themeSlot.reconfigure(themeFor(isDark)) }),
    destroy: () => view.destroy(),
  };
}
