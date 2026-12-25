import { Config } from "../../../types";
import { expandNode, flattenNode } from "../flatten-node";

const config: Config = {
  components: {
    Comp: {
      fields: { value: { type: "text" }, content: { type: "slot" } },
      render: () => <any>null,
    },
  },
};

const flattenProps = (value: unknown) =>
  flattenNode({ type: "Comp", props: { id: "comp", value } }, config).props;

const roundTrip = (value: unknown) =>
  expandNode({ type: "Comp", props: flattenProps(value) }).props?.value;

describe("flattenNode", () => {
  it("should flatten objects and arrays", () => {
    expect(flattenProps({ a: [1, { b: "2" }], c: {}, d: [] })).toEqual({
      id: "comp",
      content: null,
      "value.a.0": 1,
      "value.a.1.b": "2",
      "value.c": "__puck_{}",
      "value.d": "__puck_[]",
    });
  });

  it("should keep the reference of an object that can't be flattened", () => {
    const value = { 10: true };

    expect(flattenProps({ a: value })["value.a"]).toBe(value);
  });
});

describe("expandNode", () => {
  it.each([
    ["primitives", "text"],
    ["null and undefined", { a: null, b: undefined }],
    ["nested objects and arrays", { a: [1, [2, { b: [3] }]], c: { d: {} } }],
    ["empty objects and arrays", [[], {}, { a: [] }]],
    ["objects with numeric keys", { 10: true, 20: { a: 1 } }],
    ["nested objects with numeric keys", [{ sizes: { 2: "two" } }]],
    ["objects with dots in their keys", { "example.com": { a: [1] } }],
    ["objects with an empty key", { "": 1 }],
  ])("should restore %s", (_, value) => {
    expect(roundTrip(value)).toStrictEqual(value);
  });
});
