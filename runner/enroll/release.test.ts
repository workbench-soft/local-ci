import { strict as assert } from "node:assert";
import { test } from "node:test";
import { selectAsset } from "./release.ts";

const hash = "a".repeat(64);
function release(platform = "osx", arch = "arm64") {
  const name = `actions-runner-${platform}-${arch}-2.400.0.${platform === "win" ? "zip" : "tar.gz"}`;
  return {
    tag_name: "v2.400.0",
    body: "",
    assets: [
      {
        name,
        browser_download_url: `https://github.com/actions/runner/releases/download/v2.400.0/${name}`,
        digest: `sha256:${hash}`,
      },
    ],
  };
}
test("selects the native official asset for Intel Mac, Apple Silicon and Windows", () => {
  for (const [platform, arch] of [
    ["osx", "arm64"],
    ["osx", "x64"],
    ["win", "x64"],
  ] as const) {
    const selected = selectAsset(release(platform, arch), platform, arch);
    assert.match(selected.name, new RegExp(`${platform}-${arch}`));
    assert.equal(selected.sha256, hash);
  }
});
test("uses the official release-note checksum for older releases", () => {
  const value = release();
  value.assets[0].digest = "";
  value.body = `<!-- BEGIN SHA osx-arm64 -->${hash}<!-- END SHA osx-arm64 -->`;
  assert.equal(selectAsset(value, "osx", "arm64").sha256, hash);
});
test("fails closed on missing hashes, unknown architecture and untrusted download URLs", () => {
  const value = release();
  value.assets[0].digest = "";
  assert.throws(() => selectAsset(value, "osx", "arm64"), /SHA256/);
  assert.throws(() => selectAsset(release(), "osx", "x64"), /official runner/);
  value.assets[0].browser_download_url = "https://evil.example/runner.tar.gz";
  assert.throws(() => selectAsset(value, "osx", "arm64"), /official runner/);
  assert.throws(() => selectAsset({ tag_name: "../../bad" }, "osx", "arm64"), /invalid/);
});
