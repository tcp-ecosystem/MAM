import { JupyterFrontEnd, JupyterFrontEndPlugin } from '@jupyterlab/application';
import { EditorLanguageRegistry, IEditorLanguageRegistry } from '@jupyterlab/codemirror';
import { IRenderMimeRegistry } from '@jupyterlab/rendermime';

const PLUGIN_ID = 'mam-jupyterlab:plugin';

const MAM_EXTENSIONS = ['.mam', '.mam.md'];
const MAM_MIME = 'text/x-mam';

const MAM_TOKEN_RE =
  /(`[^`]*`)|(->|=>|\|)|(\b(?:Purpose|Inputs|Outputs|Capabilities|Rules|Workflow|Dependencies|Permissions|Tests|Examples|References|required|optional|yes|no|true|false)\b)/;

/**
 * Minimal line-based tokenizer for MAM modules.
 *
 * MAM is "Machine Agent Modules": frontmatter between `---` fences, headings,
 * code fences, and inline markdown constructs. This mirrors the canonical
 * TextMate grammar in `vscode/syntaxes/mam.tmLanguage.json` (scopeName
 * `text.html.markdown.mam`) so highlighting stays consistent across editors.
 */
function createMamStreamParser(): Record<string, any> {
  return {
    startState(): Record<string, any> {
      return { inFrontmatter: false, inCodeBlock: false, atStart: true };
    },

    copyState(state: Record<string, any>): Record<string, any> {
      return {
        inFrontmatter: Boolean(state.inFrontmatter),
        inCodeBlock: Boolean(state.inCodeBlock),
        atStart: Boolean(state.atStart)
      };
    },

    token(stream: any, state: Record<string, any>): string | null {
      if (stream.sol()) {
        const line: string = stream.string;
        const firstLine = Boolean(state.atStart);
        state.atStart = false;

        if (state.inCodeBlock) {
          if (/^\s*```/.test(line)) {
            state.inCodeBlock = false;
            stream.skipToEnd();
            return 'meta';
          }
          stream.skipToEnd();
          return 'string';
        }

        if (state.inFrontmatter) {
          if (/^\s*---\s*$/.test(line)) {
            state.inFrontmatter = false;
            stream.skipToEnd();
            return 'meta';
          }
          stream.skipToEnd();
          return 'property';
        }

        if (/^\s*---\s*$/.test(line) && firstLine) {
          state.inFrontmatter = true;
          stream.skipToEnd();
          return 'meta';
        }

        if (/^\s*```/.test(line)) {
          state.inCodeBlock = true;
          stream.skipToEnd();
          return 'meta';
        }

        if (/^\s{0,3}#{1,6}\s+/.test(line)) {
          stream.skipToEnd();
          return 'header';
        }

        if (/^\s*<!--/.test(line)) {
          stream.skipToEnd();
          return 'comment';
        }
      }

      const rest: string = stream.string.slice(stream.pos);
      const match = MAM_TOKEN_RE.exec(rest);
      if (match) {
        if (match.index > 0) {
          // Consume ordinary text before the next styled token.
          stream.pos += match.index;
          return null;
        }
        stream.pos += match[0].length;
        if (match[1]) {
          return 'string';
        }
        if (match[2]) {
          return 'operator';
        }
        return 'keyword';
      }

      stream.skipToEnd();
      return null;
    }
  };
}

function registerCodeMirrorMode(languages: IEditorLanguageRegistry | null): void {
  if (!languages || languages.findByName('mam')) {
    return;
  }
  // Register a legacy stream parser via JupyterLab 4's language registry.
  languages.addLanguage({
    name: 'mam',
    displayName: 'MAM',
    mime: MAM_MIME,
    extensions: ['mam', 'mam.md'],
    filename: /\.mam(?:\.md)?$/i,
    support: EditorLanguageRegistry.legacy(createMamStreamParser() as any)
  });
}

function registerFileTypes(app: JupyterFrontEnd): void {
  const registry = app.docRegistry;
  for (const ext of MAM_EXTENSIONS) {
    registry.addFileType({
      name: `mam${ext === '.mam' ? '' : '-md'}`,
      displayName: 'MAM Module',
      extensions: [ext],
      mimeTypes: [MAM_MIME],
      fileFormat: 'text'
    });
  }
}

function registerMimeType(renderMime: IRenderMimeRegistry): void {
  const factory = renderMime.getFactory('text/markdown');
  if (!factory) {
    return;
  }
  renderMime.addFactory({
    safe: true,
    mimeTypes: [MAM_MIME],
    createRenderer: (options) => factory.createRenderer(options),
    defaultRank: 50
  });
}

const plugin: JupyterFrontEndPlugin<void> = {
  id: PLUGIN_ID,
  autoStart: true,
  optional: [IEditorLanguageRegistry, IRenderMimeRegistry],
  activate: (
    app: JupyterFrontEnd,
    languages: IEditorLanguageRegistry | null,
    renderMime: IRenderMimeRegistry | null
  ): void => {
    registerCodeMirrorMode(languages);
    registerFileTypes(app);
    if (renderMime) {
      registerMimeType(renderMime);
    }
    app.commands.addCommand('mam:openModule', {
      label: 'Open MAM Module',
      caption: 'Open a MAM (.mam) module in the editor',
      execute: async (args: any) => {
        const path = args && typeof args.path === 'string' ? args.path : '';
        if (!path) {
          return;
        }
        const widget = await app.commands.execute('docmanager:open', { path });
        return widget;
      }
    });
    console.log('mam-jupyterlab extension activated');
  }
};

export default plugin;
