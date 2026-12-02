import { runInNewContext } from "node:vm";
import { defaultAppState } from "../../../store";
import { Config } from "../../../types";
import { expandNode } from "../flatten-node";
import { walkAppState } from "../walk-app-state";

const config: Config = {
  components: {
    Item: {
      fields: {
        value: { type: "custom", render: () => <div /> },
        rows: {
          type: "array",
          arrayFields: { value: { type: "custom", render: () => <div /> } },
        },
      },
      render: () => <div />,
    },
  },
};

it("keeps class instances in the editor data and canvas props", () => {
  class Price {
    currency = "EUR";
    #amount = 17;
    get amount() {
      return this.#amount;
    }
  }

  const price = new Price();
  const when = new Date("2025-09-12T12:00:00Z");
  const rows = [{ value: { price, when } }, price] as const;
  const item = { type: "Item", props: { id: "item", value: when, rows } };
  const state = walkAppState(
    { ...defaultAppState, data: { root: {}, content: [item] } },
    config
  );
  const { flatData } = state.indexes.nodes.item;

  for (const value of [
    state.data.content[0].props,
    expandNode(flatData).props,
  ]) {
    const props = value as typeof item.props;
    expect(props.value).toBe(when);
    expect(props.rows[0].value.price).toBe(price);
    expect(props.rows[0].value.when).toBe(when);
    expect(props.rows[1]).toBe(price);
    expect(props.rows[1].amount).toBe(17);
  }
});

it("indexes plain nested values from another window by their field paths", () => {
  const value = runInNewContext("({ nested: { label: 'text' } })");
  const item = { type: "Item", props: { id: "item", value } };
  const state = walkAppState(
    { ...defaultAppState, data: { root: {}, content: [item] } },
    config
  );
  const { flatData } = state.indexes.nodes.item;
  expect(flatData.props["value.nested.label"]).toBe("text");
  expect(expandNode(flatData).props).toHaveProperty("value", value);
});
