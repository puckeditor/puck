import { ComponentData, Config, Slot } from "../../../types";
import { mapFields, Mappers, walkField } from "../map-fields";

type Props = {
  Comp: {
    title?: string;
    plain?: string;
    nested?: { title?: string };
  };
};

const config: Config<Props> = {
  components: {
    Comp: {
      fields: {
        title: { type: "text" },
        plain: { type: "text" },
        nested: {
          type: "object",
          objectFields: {
            title: { type: "text" },
          },
        },
      },
      render: () => <div />,
    },
  },
};

const mappers: Mappers = {
  text: ({ value, propPath }) => `mapped:${propPath}:${value}`,
};

describe("mapFields", () => {
  it("runs transforms for fields that have no value set", () => {
    const result: any = mapFields(
      { type: "Comp", props: { id: "abc" } },
      mappers,
      config
    );

    // `title` has a mapper but no value in props — it should still be visited
    expect(result.props.title).toBe("mapped:title:undefined");
    expect(result.props.plain).toBe("mapped:plain:undefined");
  });

  it("still runs transforms for fields that do have a value", () => {
    const result: any = mapFields(
      { type: "Comp", props: { id: "abc", title: "Hello" } },
      mappers,
      config
    );

    expect(result.props.title).toBe("mapped:title:Hello");
  });

  it("does not add keys for field types without a mapper", () => {
    const result: any = mapFields(
      { type: "Comp", props: { id: "abc" } },
      // No mapper registered at all
      {},
      config
    );

    expect("title" in result.props).toBe(false);
    expect("plain" in result.props).toBe(false);
  });

  it("runs transforms for missing subfields of an object field", () => {
    const result: any = mapFields(
      { type: "Comp", props: { id: "abc", nested: {} } },
      mappers,
      config
    );

    expect(result.props.nested.title).toBe("mapped:nested.title:undefined");
  });

  it("walks only the given fields when fieldsToMap is provided", () => {
    const result: ComponentData = mapFields(
      { type: "Comp", props: { id: "abc", title: "Hello", plain: "World" } },
      mappers,
      config,
      false,
      true,
      ["id", "title"]
    );

    expect(result.props.title).toBe("mapped:title:Hello");
    expect("plain" in result.props).toBe(false);
  });

  it("defaults missing fields listed in fieldsToMap", () => {
    const result: ComponentData = mapFields(
      { type: "Comp", props: { id: "abc" } },
      mappers,
      config,
      false,
      true,
      ["id", "title"]
    );

    // e.g. a prop that was just deleted still gets its transform run
    expect(result.props.title).toBe("mapped:title:undefined");
  });

  it("defaults missing subfields of object values listed in fieldsToMap", () => {
    const result: ComponentData = mapFields(
      { type: "Comp", props: { id: "abc", nested: {} } },
      mappers,
      config,
      false,
      true,
      ["nested"]
    );

    expect(result.props.nested.title).toBe("mapped:nested.title:undefined");
  });

  it("correctly maps an array field and nested slot with the same name", () => {
    type TestProps = {
      Example: {
        list: { list?: Slot }[];
      };
    };

    const arraySlotConfig: Config<TestProps> = {
      components: {
        Example: {
          fields: {
            list: {
              type: "array",
              arrayFields: {
                list: { type: "slot" },
              },
            },
          },
          render: () => <div />,
        },
      },
    };

    const slotMappers: Mappers = {
      slot: ({ value, propPath }) => ({
        mappedPath: propPath,
        content: value,
      }),
    };

    const result = mapFields(
      {
        type: "Example",
        props: {
          id: "abc",
          list: [{ list: [] }],
        },
      },
      slotMappers,
      arraySlotConfig
    );

    expect(result.props.list).toEqual([
      {
        list: {
          mappedPath: "list[0].list",
          content: [],
        },
      },
    ]);
  });

  describe("slot fields", () => {
    const slotConfig: Config = {
      components: {
        WithSlot: {
          fields: {
            breadcrumb: { type: "slot" },
            title: { type: "text" },
          },
          render: () => <div />,
        },
      },
    };

    const slotMappers: Mappers = {
      slot: ({ value }) => ({ slot: value }),
      text: ({ value }) => `mapped:${value}`,
    };

    it("maps an array value under a slot field", () => {
      const result: any = mapFields(
        { type: "WithSlot", props: { id: "abc", breadcrumb: [] } },
        slotMappers,
        slotConfig
      );

      expect(result.props.breadcrumb).toEqual({ slot: [] });
    });

    it("leaves objects without a field definition unchanged", () => {
      const custom = {
        breadcrumb: "x",
        title: "y",
        nested: { breadcrumb: {}, title: "z" },
      };

      const result: any = mapFields(
        {
          type: "WithSlot",
          props: { id: "abc", breadcrumb: [], title: "t", custom },
        },
        slotMappers,
        slotConfig
      );

      expect(result.props.breadcrumb).toEqual({ slot: [] });
      expect(result.props.title).toBe("mapped:t");
      expect(result.props.custom).toEqual(custom);
    });

    it("walks a value described by the given fields when there is no propKey", () => {
      // How ArrayField walks a single array item
      const result = walkField({
        value: { breadcrumb: [], title: "t" },
        fields: slotConfig.components.WithSlot.fields!,
        mappers: slotMappers,
        config: slotConfig,
      });

      expect(result).toEqual({ breadcrumb: { slot: [] }, title: "mapped:t" });
    });

    it("logs an error instead of throwing for a non-array slot value", () => {
      const errorSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});

      const result: any = mapFields(
        { type: "WithSlot", props: { id: "abc", breadcrumb: "x" } },
        slotMappers,
        slotConfig
      );

      expect(result.props.breadcrumb).toBe("x");
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith(
        'Puck: slot "breadcrumb" on component "abc" must be an array of components, received string.'
      );

      errorSpy.mockRestore();
    });
  });
});
