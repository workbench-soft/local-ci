// pnpm makes a true directory symlink on Windows whenever the process may create one, and an
// elevated runner may. Windows build 26300 then refuses to let the elevated runner follow it:
// "UNKNOWN: unknown error, open". A junction is followed, so this preload turns each directory
// link a Node process makes into a junction. Only Windows, only directory links.
"use strict";
if (process.platform === "win32") {
  const fs = require("node:fs");
  const path = require("node:path");
  const toJunction = (target, link, type) => {
    const absolute = path.resolve(path.dirname(path.resolve(String(link))), String(target));
    if (type === "dir") return [absolute, "junction"];
    if (type != null) return [target, type];
    try {
      return fs.statSync(absolute).isDirectory() ? [absolute, "junction"] : [target, type];
    } catch {
      return [target, type];
    }
  };
  const { symlink, symlinkSync } = fs;
  const symlinkPromise = fs.promises.symlink;
  fs.symlink = function (target, link, type, callback) {
    if (typeof type === "function") [type, callback] = [undefined, type];
    [target, type] = toJunction(target, link, type);
    return symlink.call(fs, target, link, type, callback);
  };
  fs.symlinkSync = (target, link, type) => {
    [target, type] = toJunction(target, link, type);
    return symlinkSync(target, link, type);
  };
  fs.promises.symlink = (target, link, type) => {
    [target, type] = toJunction(target, link, type);
    return symlinkPromise(target, link, type);
  };
  require("node:module").syncBuiltinESMExports();
}
