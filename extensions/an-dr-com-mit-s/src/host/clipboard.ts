import { vscodeUiPort } from "@/host/vscodeUiPort";

export function copyToClipboard(text: string) {
  return vscodeUiPort.copyToClipboard(text);
}
