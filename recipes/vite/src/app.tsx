import { lazy, use } from "react";
import type { Data } from "@puckeditor/core";
import { Render } from "@puckeditor/core";

import { getPage } from "./lib/pages";
import { resolvePuckPath } from "./lib/resolve-puck-path";
import { config } from "./puck.config";

// Only load the editor and its styles on `/edit` routes
const Editor = lazy(() => import("./editor"));

const { isEditorRoute, path } = resolvePuckPath(window.location.pathname);
const pagePromise = getPage(path);

// Empty shell for new pages
const emptyPage: Data = {
  content: [],
  root: {
    props: {
      title: "",
    },
  },
};

export function App() {
  const page = use(pagePromise);

  if (isEditorRoute) {
    return (
      <>
        <title>{`Edit: ${path}`}</title>
        <Editor path={path} data={page ?? emptyPage} />
      </>
    );
  }

  if (!page) return <p>Not Found</p>;

  return (
    <>
      <title>{page.root.props?.title ?? ""}</title>
      <Render config={config} data={page} />
    </>
  );
}
