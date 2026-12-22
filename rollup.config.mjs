import commonjs from "@rollup/plugin-commonjs";
import nodeResolve from "@rollup/plugin-node-resolve";
import terser from "@rollup/plugin-terser";

export default ["app", "posthog"].map(name => ({
  input: name === "app" ? "src/assets/js/app.js" : "posthog-js/full/no-external",
  output: {
    file: `dist/assets/js/${name}.js`,
    format: name === "app" ? "cjs" : "es",
    sourcemap: true,
  },
  plugins: [nodeResolve({ browser: true }), commonjs(), terser()],
}));
