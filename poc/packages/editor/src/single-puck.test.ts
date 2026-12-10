import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

const resolvedFrom = (workspace: string) =>
  realpathSync(
    createRequire(resolve(root, workspace, "package.json")).resolve(
      "@puckeditor/core/package.json",
    ),
  );

// Two installed copies give <Puck> and usePuck separate React contexts, so usePuck throws "must be used inside <Puck>"
describe("@puckeditor/core", () => {
  it("resolves to one installed copy from every workspace that uses it", () => {
    const copies = new Set(
      ["apps/storefront", "packages/blocks", "packages/editor"].map(
        resolvedFrom,
      ),
    );

    expect([...copies]).toHaveLength(1);
  });
});
