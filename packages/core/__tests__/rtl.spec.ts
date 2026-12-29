import { readFileSync } from "node:fs";
import { parse } from "postcss";

function styles(component: string, selector: string) {
  const css = readFileSync(
    `${__dirname}/../components/${component}/styles.module.css`,
    "utf8"
  );
  const declarations: Record<string, string> = {};
  parse(css).walkRules(selector, (rule) => {
    rule.walkDecls(({ prop, value }) => {
      declarations[prop] = value;
    });
  });
  return declarations;
}

describe("RTL editor styles", () => {
  it("mirrors breadcrumb separators", () => {
    expect(
      styles("Breadcrumbs", ".Breadcrumbs-breadcrumb:dir(rtl) > svg").transform
    ).toBe("scaleX(-1)");
  });

  it("mirrors the caret around the expanded icon's rotation", () => {
    const layer = "LayerTree/components/layer";
    expect(styles(layer, ".Layer-caret:dir(rtl)").transform).toBe("scaleX(-1)");
    expect(
      styles(layer, ".Layer--isExpanded > .Layer-inner > .Layer-caret svg")
        .transform
    ).toBe("rotate(90deg)");
  });

  it("reserves space for the plugin bar at the inline start", () => {
    const header = "Puck/components/Header";
    expect(styles(header, ".PuckHeader")["padding-inline-start"]).toBe("67px");
    expect(
      styles(header, ".PuckHeader-inner")["border-inline-start"]
    ).toContain("solid");
    expect(
      styles(header, ".PuckHeader--hidePlugins")["padding-inline-start"]
    ).toBe("0");
    expect(
      styles(header, ".PuckHeader--hidePlugins .PuckHeader-inner")[
        "border-inline-start"
      ]
    ).toBe("none");
  });

  it.each(["", " .Input-radioInner"])(
    "rounds the outer radio corners%s",
    (child) => {
      const first = styles("AutoField", `.Input-radio:first-of-type${child}`);
      const last = styles("AutoField", `.Input-radio:last-of-type${child}`);
      for (const edge of ["start", "end"]) {
        expect(first[`border-${edge}-start-radius`]).toBeDefined();
        expect(last[`border-${edge}-end-radius`]).toBeDefined();
      }
    }
  );
});
