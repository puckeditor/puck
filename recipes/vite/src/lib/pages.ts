import type { Data } from "@puckeditor/core";

// Pages are only stored in this browser. These functions are async so you can
// replace them with requests to your own backend.
const getStorageKey = (path: string) => `puck-vite-recipe:${path}`;

// Shown until the page is published for the first time
const examplePages: Record<string, Data> = {
  "/": {
    content: [
      {
        type: "HeadingBlock",
        props: {
          id: "HeadingBlock-1694032984497",
          title: "Edit this page by adding /edit to the end of the URL",
        },
      },
    ],
    root: { props: { title: "Puck + Vite demo" } },
  },
};

export async function getPage(path: string): Promise<Data | null> {
  return readPage(path) ?? examplePages[path] ?? null;
}

export async function savePage(path: string, data: Data) {
  localStorage.setItem(getStorageKey(path), JSON.stringify(data));
}

function readPage(path: string): Data | null {
  const storedPage = localStorage.getItem(getStorageKey(path));

  if (!storedPage) return null;

  try {
    const page = JSON.parse(storedPage);

    return Array.isArray(page?.content) && page.root ? page : null;
  } catch (error) {
    console.error(`Ignoring invalid data stored for ${path}`, error);

    return null;
  }
}
