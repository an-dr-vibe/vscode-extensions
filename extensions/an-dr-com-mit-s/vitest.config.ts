import path from "node:path";

import { defineConfig } from "vitest/config";

const alias = [
  {
    find: /^@an-dr\/commits-core-protocol\//,
    replacement: path.resolve(__dirname, "vendor/commits/packages/core-protocol/src") + "/"
  },
  {
    find: /^@an-dr\/commits-core-backend\//,
    replacement: path.resolve(__dirname, "vendor/commits/packages/core-backend/src") + "/"
  },
  {
    find: /^@an-dr\/commits-core-ui-widgets\//,
    replacement: path.resolve(__dirname, "vendor/commits/packages/core-ui-widgets/src") + "/"
  },
  {
    find: /^@an-dr\/commits-core-ui-graph-view\//,
    replacement: path.resolve(__dirname, "vendor/commits/packages/core-ui-graph-view/src") + "/"
  },
  {
    find: /^@an-dr\/commits-webview-shell\/assets\//,
    replacement: path.resolve(__dirname, "vendor/commits/packages/webview-shell/assets") + "/"
  },
  {
    find: /^@an-dr\/commits-webview-shell\//,
    replacement: path.resolve(__dirname, "vendor/commits/packages/webview-shell/src") + "/"
  },
  { find: /^@\//, replacement: path.resolve(__dirname, "src") + "/" },
  { find: /^@tests\//, replacement: path.resolve(__dirname, "tests") + "/" }
];

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "backend",
          include: ["tests/backend/**/*.test.ts"]
        }
      },
      {
        // Deliberately no vscode alias: this project proves the core runs with
        // the module genuinely absent, not merely mocked.
        resolve: { alias },
        test: {
          name: "core",
          include: ["tests/core/**/*.test.ts"]
        }
      },
      {
        resolve: {
          alias: [
            ...alias,
            {
              find: "vscode",
              replacement: path.resolve(__dirname, "tests/extension/__mocks__/vscode.ts")
            }
          ]
        },
        test: {
          name: "extension",
          include: ["tests/extension/**/*.test.ts"]
        }
      },
      {
        resolve: {
          alias: [
            ...alias,
            {
              find: "vscode",
              replacement: path.resolve(__dirname, "tests/webview/__mocks__/vscode.ts")
            }
          ]
        },
        test: {
          name: "webview",
          environment: "jsdom",
          include: ["tests/webview/**/*.test.ts"],
          setupFiles: ["tests/webview/setup.ts"]
        }
      }
    ]
  }
});
