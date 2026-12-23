import type { Data } from "@puckeditor/core";
import { Puck } from "@puckeditor/core";
import "@puckeditor/core/puck.css";

import { savePage } from "./lib/pages";
import { config } from "./puck.config";

export default function Editor({ path, data }: { path: string; data: Data }) {
  return (
    <Puck
      config={config}
      data={data}
      onPublish={async (data) => {
        await savePage(path, data);
      }}
    />
  );
}
