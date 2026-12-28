export type DocTheme = 'vscode' | 'light' | 'dark' | 'sepia';

export type CommentStatus = 'open' | 'resolved';

export interface TextCommentTarget {
    type: 'text';
    selectedText: string;
    contextBefore: string;
    contextAfter: string;
    heading: string | null;
    headingId: string | null;
    sourceLine: number | null;
}

export interface ImageCommentTarget {
    type: 'image';
    imageSrc: string;
    imageAlt: string;
    heading: string | null;
    headingId: string | null;
    sourceLine: number | null;
}

export type CommentTarget = TextCommentTarget | ImageCommentTarget;

export interface DocComment {
    id: string;
    /** Workspace-relative POSIX path, e.g. "docs/architecture/overview.md". */
    file: string;
    status: CommentStatus;
    target: CommentTarget;
    body: string;
    createdAt: string;
    updatedAt: string;
}

export interface CommentsFileData {
    schemaVersion: 1;
    updatedAt: string;
    comments: DocComment[];
}

export interface DocPageInfo {
    /** Workspace-relative POSIX path. */
    relativePath: string;
    /** Absolute filesystem path. */
    fsPath: string;
    /** Display title extracted from the first H1 or derived from filename. */
    title: string;
    /** Folder relative path ("" for workspace root). */
    folder: string;
    /** File basename including extension. */
    fileName: string;
}

export interface DocNavFolder {
    kind: 'folder';
    name: string;
    relativePath: string;
    /** Present when this folder contains an index.md / index.markdown file, making the folder itself a document page with nested pages. */
    indexPage?: DocPageInfo;
    openCommentCount?: number;
    children: DocNavNode[];
}

export interface DocNavPage {
    kind: 'page';
    page: DocPageInfo;
    openCommentCount: number;
}

export type DocNavNode = DocNavFolder | DocNavPage;

export interface TocHeading {
    level: number;
    text: string;
    id: string;
    sourceLine: number | null;
}

export interface RenderedDocument {
    page: DocPageInfo;
    html: string;
    headings: TocHeading[];
    breadcrumbs: Array<{ label: string; isFile: boolean }>;
    prevPage: { relativePath: string; title: string } | null;
    nextPage: { relativePath: string; title: string } | null;
}

export interface CreateCommentPayload {
    file: string;
    target: CommentTarget;
    body: string;
}

/** Messages sent from the webview to the extension host. */
export type WebviewToExtensionMessage =
    | { type: 'ready' }
    | { type: 'navigatePage'; relativePath: string; anchor?: string }
    | { type: 'navigateBack' }
    | { type: 'navigateForward' }
    | { type: 'openExternal'; url: string }
    | { type: 'openInEditor'; relativePath: string; line?: number }
    | { type: 'setTheme'; theme: DocTheme }
    | { type: 'createComment'; payload: CreateCommentPayload }
    | { type: 'editComment'; id: string; body: string }
    | { type: 'toggleResolveComment'; id: string }
    | { type: 'deleteComment'; id: string }
    | { type: 'openCommentsExport' }
    | { type: 'openCommentsJson' };

/** Messages sent from the extension host to the webview. */
export type ExtensionToWebviewMessage =
    | {
          type: 'state';
          theme: DocTheme;
          workspaceName: string;
          navTree: DocNavNode[];
          currentDoc: RenderedDocument | null;
          pageComments: DocComment[];
          allCommentCounts: Record<string, number>;
          canGoBack: boolean;
          canGoForward: boolean;
          defaultShowCommentsSidebar: boolean;
          focusCommentId?: string;
          anchor?: string;
          preserveScroll?: boolean;
      };
