export function sceneMediaURL(filename) {
  return new URL('./assets/scenes/' + filename, import.meta.url).href;
}
