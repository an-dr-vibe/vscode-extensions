const fs = require("node:fs");
const path = require("node:path");

const esbuild = require("esbuild");

const production = process.argv.includes("--production");
const watch = process.argv.includes("--watch");

/**
 * Ships the GIT_ASKPASS wrapper beside the compiled helper. It is copied
 * rather than bundled because Git executes it as a shell script, and it is
 * marked executable so Git can run it on Linux and macOS.
 */
function copyAskpassShellWrapper() {
  const target = path.join(__dirname, "out", "askpass.sh");
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(__dirname, "src", "askpass", "askpass.sh"), target);
  fs.chmodSync(target, 0o755);
}

const esbuildProblemMatcherPlugin = {
  name: "esbuild-problem-matcher",
  setup(build) {
    build.onStart(() => {
      console.log("[watch] build started");
    });
    build.onEnd((result) => {
      result.errors.forEach(({ text, location }) => {
        console.error(`✘ [ERROR] ${text}`);
        console.error(`    ${location.file}:${location.line}:${location.column}:`);
      });
      console.log("[watch] build finished");
    });
  }
};

/**
 * The shared packages come from the Commits app repository, checked out as the
 * vendor/commits submodule; their paths there are its integration contract.
 */
const SHARED_PACKAGES = path.join(__dirname, "vendor", "commits", "packages");

/** Package specifier prefix → the folder it resolves into. */
const SHARED_ALIASES = [
  ["@an-dr/commits-core-protocol/", path.join(SHARED_PACKAGES, "core-protocol", "src")],
  ["@an-dr/commits-core-backend/", path.join(SHARED_PACKAGES, "core-backend", "src")],
  ["@an-dr/commits-core-ui-widgets/", path.join(SHARED_PACKAGES, "core-ui-widgets", "src")],
  ["@an-dr/commits-core-ui-graph-view/", path.join(SHARED_PACKAGES, "core-ui-graph-view", "src")],
  ["@an-dr/commits-webview-shell/assets/", path.join(SHARED_PACKAGES, "webview-shell", "assets")],
  ["@an-dr/commits-webview-shell/", path.join(SHARED_PACKAGES, "webview-shell", "src")]
];

/**
 * Copies the shared webview stylesheets beside the bundles, so the webview
 * loads everything it needs from out/.
 */
function copyWebviewStyles() {
  for (const file of ["main.css", "dropdown.css"]) {
    fs.copyFileSync(
      path.join(SHARED_PACKAGES, "webview-shell", "assets", file),
      path.join(__dirname, "out", file)
    );
  }
}

/**
 * Writes the icon-font stylesheet for the Tabler glyphs the shared webview
 * uses, with the font inlined as a data URL so the webview loads no font file.
 * The class-to-codepoint map comes from the shared shell, as the app's does.
 */
function writeTablerIconsCss() {
  const icons = {
    ...JSON.parse(
      fs.readFileSync(
        path.join(SHARED_PACKAGES, "webview-shell", "assets", "tabler-icons.json"),
        "utf8"
      )
    ),
    // The sidebar's pull button; the graph tab folds pull into its fetch menu.
    "ti-arrow-down": "\\ea16"
  };
  const font = fs.readFileSync(
    require.resolve("@tabler/icons-webfont/dist/fonts/tabler-icons.woff2")
  );
  const rules = Object.entries(icons)
    .map(([className, codepoint]) => `.${className}:before{content:"${codepoint}"}`)
    .join("");
  const css =
    `@font-face{font-family:"tabler-icons";src:url(data:font/woff2;base64,${font.toString("base64")}) format("woff2");font-weight:400;font-style:normal}` +
    '.ti{font-family:"tabler-icons"!important;font-style:normal;font-weight:400;font-variant:normal;text-transform:none;line-height:1;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}' +
    rules;
  fs.writeFileSync(path.join(__dirname, "out", "tabler-icons.css"), css);
}

/** Ships the sidebar's stylesheet, which lays the shared widgets out as stacked sections. */
function copySidebarStyles() {
  fs.copyFileSync(
    path.join(__dirname, "src", "webview", "sidebar", "sidebar.css"),
    path.join(__dirname, "out", "sidebar.css")
  );
}

const aliasPlugin = {
  name: "alias",
  setup(build) {
    // The shared packages are not folders under src, so they resolve by
    // package name and keep their own boundary.
    build.onResolve({ filter: /^@an-dr\/commits-(core-[a-z-]+|webview-shell)\// }, async (args) => {
      const [prefix, folder] = SHARED_ALIASES.find(([p]) => args.path.startsWith(p));
      const resolved = path.join(folder, args.path.slice(prefix.length));
      return build.resolve(resolved, { kind: args.kind, resolveDir: path.dirname(resolved) });
    });
    build.onResolve({ filter: /^@\// }, async (args) => {
      const resolved = path.resolve(__dirname, "src", args.path.slice(2));
      return build.resolve(resolved, { kind: args.kind, resolveDir: path.dirname(resolved) });
    });
  }
};

/** Stops with the fix when the vendor/commits submodule was never checked out. */
function requireSharedPackages() {
  if (!fs.existsSync(path.join(SHARED_PACKAGES, "core-backend", "src"))) {
    console.error(
      "✘ vendor/commits is empty. Check out the shared packages first:\n" +
        "    git submodule update --init extensions/an-dr-com-mit-s/vendor/commits"
    );
    process.exit(1);
  }
}

async function main() {
  requireSharedPackages();
  const extension = await esbuild.context({
    entryPoints: ["src/extension/main.ts"],
    bundle: true,
    format: "cjs",
    minify: production,
    sourcemap: !production,
    sourcesContent: false,
    platform: "node",
    target: "es6",
    outfile: "out/extension.js",
    external: ["vscode"],
    logLevel: "silent",
    plugins: [aliasPlugin, esbuildProblemMatcherPlugin]
  });

  const webview = await esbuild.context({
    entryPoints: ["src/webview/main.ts"],
    bundle: true,
    format: "iife",
    minify: production,
    sourcemap: !production,
    sourcesContent: false,
    target: "es6",
    outfile: "out/web.min.js",
    logLevel: "silent",
    plugins: [aliasPlugin, esbuildProblemMatcherPlugin]
  });

  const sidebar = await esbuild.context({
    entryPoints: ["src/webview/sidebar/main.ts"],
    bundle: true,
    format: "iife",
    minify: production,
    sourcemap: !production,
    sourcesContent: false,
    target: "es2020",
    outfile: "out/sidebar.js",
    logLevel: "silent",
    plugins: [aliasPlugin, esbuildProblemMatcherPlugin]
  });

  // Git spawns this one as its own process, so it is a separate entry point
  // rather than part of the extension bundle.
  const askpass = await esbuild.context({
    entryPoints: ["src/askpass/askpassMain.ts"],
    bundle: true,
    format: "cjs",
    minify: production,
    sourcemap: !production,
    sourcesContent: false,
    platform: "node",
    target: "es6",
    outfile: "out/askpass.js",
    logLevel: "silent",
    plugins: [aliasPlugin, esbuildProblemMatcherPlugin]
  });

  copyAskpassShellWrapper();
  copyWebviewStyles();
  writeTablerIconsCss();
  copySidebarStyles();

  if (watch) {
    await Promise.all([extension.watch(), webview.watch(), sidebar.watch(), askpass.watch()]);
  } else {
    await extension.rebuild();
    await extension.dispose();
    await webview.rebuild();
    await webview.dispose();
    await sidebar.rebuild();
    await sidebar.dispose();
    await askpass.rebuild();
    await askpass.dispose();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
