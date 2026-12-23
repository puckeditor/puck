# Puck + Vite recipe

[Puck](https://puckeditor.com) is the open-source visual editor for React.

This recipe connects Puck to a client-side [React](https://react.dev) app built with [Vite](https://vite.dev), so you can create and edit pages for any route in this app.

## Core concepts

If you're new to Puck, this section introduces the core concepts you need to know.

### Puck

The Puck visual editor has three main parts: a config, the editor, and the renderer.

#### Config

The [config](https://puckeditor.com/docs/integrating-puck/component-configuration) registers the components users can use to build pages in the editor and the fields they can edit.

```tsx
const config = {
  components: {
    HeadingBlock: {
      fields: {
        title: { type: "text" },
      },
      render: ({ title }) => <h1>{title}</h1>,
    },
  },
};
```

#### The editor

The [`<Puck>`](https://puckeditor.com/docs/api-reference/components/puck) component renders the editor. It uses a config, exports [pages as JSON](https://puckeditor.com/docs/api-reference/data-model/data), and accepts initial page data for editing existing pages.

```tsx
<Puck
  config={config} // The components available to the editor
  data={data} // The page JSON to edit
  onPublish={(data) => {
    // Save data to your database
  }}
/>
```

#### The renderer

The [`<Render>`](https://puckeditor.com/docs/api-reference/components/render) component renders pages. It expects the page JSON and the config used to create that page.

```tsx
<Render
  config={config} // The components used to create the page
  data={data} // The page JSON to render
/>
```

## Run the recipe

### 1. Start the development server

Run:

```sh
npm run dev
```

Once the server is running, navigate to [http://localhost:5173](http://localhost:5173) to view the home page, or [http://localhost:5173/edit](http://localhost:5173/edit) to edit it with Puck.

### 2. Create a page

Navigate to [http://localhost:5173/edit](http://localhost:5173/edit), open the `Blocks` tab in the left sidebar and build your page by dragging components onto the canvas.

### 3. Publish the page

Once your page is ready, select **Publish** in the header to save the result, then navigate to [http://localhost:5173](http://localhost:5173) to view the published page.

You can also create a page at any path by navigating to `/your/path/edit` and publishing it. The route `/your/path` will render the page.

## How it works

When a URL ends in `/edit`, `resolvePuckPath` (`src/lib/resolve-puck-path.ts`) returns the path of the page being edited. `src/app.tsx` loads the saved page, or starts with an empty page if the path is new.

Selecting **Publish** calls `savePage` in `src/lib/pages.ts`, which writes the page JSON to [`localStorage`](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage). The page route then reads the same data and renders it with [`<Render>`](https://puckeditor.com/docs/api-reference/components/render).

This keeps the recipe free of a server, but published pages are only visible in the browser that published them. Clearing the site data deletes them.

The table below shows the files that implement this flow.

| File                           | Purpose                                                                                            |
| ------------------------------ | -------------------------------------------------------------------------------------------------- |
| `src/puck.config.tsx`          | Defines the components, fields, and default props available to Puck. Add your own components here. |
| `src/app.tsx`                  | Loads the page for the current URL, then renders the editor or published page.                     |
| `src/editor.tsx`               | Renders the editor and saves the page when it's published.                                         |
| `src/lib/pages.ts`             | Reads and writes page data in `localStorage`. Replace this with requests to your own backend.      |
| `src/lib/resolve-puck-path.ts` | Maps an `/edit` URL to the path of the page being edited.                                          |

## Before deploying to production

Before deploying this recipe, make sure to:

- **Use a real database.** Replace the functions in `src/lib/pages.ts` with requests to your own backend, so everyone can see published pages.
- **Protect the editor and publishing.** The `/edit` routes are public by default. Add authentication, and check on your backend that only trusted users can publish pages.
- **Add your component library.** Replace the example `HeadingBlock` in `src/puck.config.tsx` with the components and fields your users need.
- **Choose a deployment strategy.** `npm run build` creates a static site in `dist`. Configure your host to serve `index.html` for all routes.

## Learn more

- [Puck documentation](https://puckeditor.com/docs)
- [Getting started with Puck](https://puckeditor.com/docs/getting-started)
- [Integrating Puck](https://puckeditor.com/docs/integrating-puck/component-configuration)
- [Vite documentation](https://vite.dev/guide)
- [Puck Discord](https://discord.gg/D9e4E3MQVZ)
