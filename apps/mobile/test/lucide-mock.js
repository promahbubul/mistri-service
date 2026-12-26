// lucide-react-native ships only ESM (.mjs), which Jest cannot load here; tests do not need the
// drawings, so every icon is an empty component with the same name.
const icon = (name) => {
  const Icon = () => null;
  Icon.displayName = name;
  return Icon;
};
module.exports = new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : icon(name)) });
