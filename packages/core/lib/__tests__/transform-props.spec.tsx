import { transformProps } from "../transform-props";

jest.spyOn(console, "warn").mockImplementation(() => {});

describe("transformProps method", () => {
  it("should migrate props for the root", () => {
    expect(
      transformProps(
        { content: [], root: { props: { title: "Hello, world" } } },
        {
          root: (props) => ({
            updatedTitle: props.title,
          }),
        }
      )
    ).toEqual({
      content: [],
      root: { props: { updatedTitle: "Hello, world" } },
      zones: {},
    });
  });

  // DEPRECATED
  it("should migrate props for the legacy roots", () => {
    expect(
      transformProps(
        { content: [], root: { title: "Hello, world" } },
        {
          root: (props) => ({
            updatedTitle: props.title,
          }),
        }
      )
    ).toEqual({
      content: [],
      root: { updatedTitle: "Hello, world" },
      zones: {},
    });
  });

  it("should migrate props for a specified component", () => {
    expect(
      transformProps(
        {
          content: [
            {
              type: "HeadingBlock",
              props: { title: "Hello, world", id: "123" },
            },
          ],

          root: { props: { title: "Hello, world" } },
          zones: {
            MyZone: [
              {
                type: "HeadingBlock",
                props: { title: "Hello, other world", id: "456" },
              },
            ],
          },
        },
        {
          HeadingBlock: (props) => ({
            heading: props.title,
          }),
        }
      )
    ).toMatchInlineSnapshot(`
      {
        "content": [
          {
            "props": {
              "heading": "Hello, world",
              "id": "123",
            },
            "type": "HeadingBlock",
          },
        ],
        "root": {
          "props": {
            "title": "Hello, world",
          },
        },
        "zones": {
          "MyZone": [
            {
              "props": {
                "heading": "Hello, other world",
                "id": "456",
              },
              "type": "HeadingBlock",
            },
          ],
        },
      }
    `);
  });

  // DEPRECATED - Check DropZone children are transformed
  it("transforms a zone component after its slot children, once each", () => {
    const data = {
      root: {},
      content: [],
      zones: {
        "root:sidebar": [
          {
            type: "Row",
            props: {
              id: "row",
              children: [{ type: "Text", props: { id: "text", title: "old" } }],
            },
          },
        ],
      },
    };
    const seen: string[] = [];
    const result = transformProps(
      data,
      {
        Row: (props) => {
          seen.push(props.id);
          return {
            children: props.children,
            label: props.children[0].props.title,
          };
        },
        Text: (props) => {
          seen.push(props.id);
          return { title: "new" };
        },
      },
      {
        components: {
          Row: { fields: { children: { type: "slot" } }, render: () => null },
          Text: { render: () => null },
        },
      }
    );

    expect(seen).toEqual(["text", "row"]);
    expect(result.zones?.["root:sidebar"][0].props).toMatchObject({
      id: "row",
      label: "new",
      children: [{ type: "Text", props: { id: "text", title: "new" } }],
    });
    expect(data.zones["root:sidebar"][0].props.children[0].props.title).toBe(
      "old"
    );
  });

  it("should migrate props for slots", () => {
    expect(
      transformProps(
        {
          content: [
            {
              type: "Flex",
              props: {
                id: "Flex-1",
                content: [
                  {
                    type: "HeadingBlock",
                    props: { title: "Hello, other world", id: "456" },
                  },
                ],
              },
            },
          ],
          root: {
            props: {
              content: [
                {
                  type: "HeadingBlock",
                  props: { title: "Hello, other world", id: "456" },
                },
              ],
            },
          },
        },
        {
          HeadingBlock: (props) => ({
            heading: props.title,
          }),
        },
        {
          root: {
            fields: { content: { type: "slot" } },
          },
          components: {
            Flex: {
              fields: { content: { type: "slot" } },
              render: () => <div />,
            },
            HeadingBlock: {
              fields: { title: { type: "text" } },
              render: () => <div />,
            },
          },
        }
      )
    ).toMatchInlineSnapshot(`
      {
        "content": [
          {
            "props": {
              "content": [
                {
                  "props": {
                    "heading": "Hello, other world",
                    "id": "456",
                  },
                  "type": "HeadingBlock",
                },
              ],
              "id": "Flex-1",
            },
            "type": "Flex",
          },
        ],
        "root": {
          "props": {
            "content": [
              {
                "props": {
                  "heading": "Hello, other world",
                  "id": "456",
                },
                "type": "HeadingBlock",
              },
            ],
          },
        },
        "zones": {},
      }
    `);
  });
});
