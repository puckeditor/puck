import {
  ReactElement,
  ReactNode,
  Ref,
  useContext,
  useMemo,
  useState,
} from "react";
import { useDraggable, useDroppable } from "@dnd-kit/react";
import { Feedback } from "@dnd-kit/dom";

import { useAppStore } from "../../store";
import getClassNameFactory from "../../lib/get-class-name-factory";
import { generateId } from "../../lib/generate-id";
import { useSafeId } from "../../lib/use-safe-id";
import { useMessage } from "../../lib/use-message";

import { SearchField } from "../SearchField";
import { DragIcon } from "../DragIcon";
import { useDragListener } from "../DragDropContext";
import { ZoneStoreContext } from "../DropZone/context";
import { useDropAnimation } from "../DragDropContext/use-drop-animation";

import styles from "./styles.module.css";

const getClassName = getClassNameFactory("Drawer", styles);
const getClassNameItem = getClassNameFactory("DrawerItem", styles);

/**
 * The default search input for filtering components in the component list.
 */
const DefaultDrawerSearch = () => {
  const query = useAppStore((s) => s.state.ui.componentListQuery ?? "");
  const setUi = useAppStore((s) => s.setUi);
  const label = useMessage("drawer-search");

  return (
    <SearchField
      value={query}
      onChange={(componentListQuery) => setUi({ componentListQuery })}
      label={label}
      placeholder={label}
    />
  );
};

/**
 * The component list search bar for the drawer.
 */
const DrawerSearch = ({ className }: { className?: string }) => {
  const SearchOverride = useAppStore((s) => s.overrides.drawerSearch);

  // Hide the search if the override is null
  if (SearchOverride === null) return null;

  const search = SearchOverride ? (
    <SearchOverride>
      <DefaultDrawerSearch />
    </SearchOverride>
  ) : (
    <DefaultDrawerSearch />
  );

  return <div className={className}>{search}</div>;
};

export const DrawerItemInner = ({
  children,
  name,
  label,
  dragRef,
  isDragDisabled,
}: {
  children?: (props: { children: ReactNode; name: string }) => ReactElement;
  name: string;
  label?: string;
  dragRef?: Ref<any>;
  isDragDisabled?: boolean;
}) => {
  const CustomInner = useMemo(
    () =>
      children ||
      (({ children }: { children: ReactNode; name: string }) => (
        <div className={getClassNameItem("default")}>{children}</div>
      )),
    [children]
  );

  return (
    <div
      className={getClassNameItem({ disabled: isDragDisabled })}
      ref={dragRef}
      onMouseDown={(e) => e.preventDefault()}
      data-testid={dragRef ? `drawer-item:${name}` : ""}
      data-puck-drawer-item
    >
      <CustomInner name={name}>
        <div className={getClassNameItem("draggableWrapper")}>
          <div className={getClassNameItem("draggable")}>
            <div className={getClassNameItem("name")}>{label ?? name}</div>
            <div className={getClassNameItem("icon")}>
              <DragIcon />
            </div>
          </div>
        </div>
      </CustomInner>
    </div>
  );
};

/**
 * Wrap `useDraggable`, remounting it when the `id` changes.
 *
 * Could be removed by remounting `useDraggable` upstream in dndkit on `id` changes.
 */
const DrawerItemDraggable = ({
  children,
  name,
  label,
  id,
  isDragDisabled,
}: {
  children?: (props: { children: ReactNode; name: string }) => ReactElement;
  name: string;
  label?: string;
  id: string;
  isDragDisabled?: boolean;
}) => {
  const zoneStore = useContext(ZoneStoreContext);
  const dropAnimation = useDropAnimation(zoneStore);

  const { ref } = useDraggable({
    id,
    data: { componentType: name },
    disabled: isDragDisabled,
    type: "drawer",
    plugins: [Feedback.configure({ dropAnimation })],
  });

  return (
    <div className={getClassName("draggable")}>
      <DrawerItemInner
        name={name}
        label={label}
        dragRef={ref}
        isDragDisabled={isDragDisabled}
      >
        {children}
      </DrawerItemInner>
    </div>
  );
};

const DrawerItem = ({
  name,
  children,
  id,
  label,
  index,
  isDragDisabled,
}: {
  name: string;
  children?: (props: { children: ReactNode; name: string }) => ReactElement;
  id?: string;
  label?: string;
  index?: number; // TODO deprecate
  isDragDisabled?: boolean;
}) => {
  const resolvedId = id || name;
  const [dynamicId, setDynamicId] = useState(generateId(resolvedId));

  if (typeof index !== "undefined") {
    console.error(
      "Warning: The `index` prop on Drawer.Item is deprecated and no longer required."
    );
  }

  useDragListener(
    "dragend",
    () => {
      setDynamicId(generateId(resolvedId));
    },
    [resolvedId]
  );

  return (
    <div key={dynamicId}>
      <DrawerItemDraggable
        name={name}
        label={label}
        id={dynamicId}
        isDragDisabled={isDragDisabled}
      >
        {children}
      </DrawerItemDraggable>
    </div>
  );
};

export const Drawer = ({
  children,
  droppableId,
  direction,
}: {
  children: ReactNode;
  droppableId?: string; // TODO deprecate
  direction?: "vertical" | "horizontal"; // TODO deprecate
}) => {
  if (droppableId) {
    console.error(
      "Warning: The `droppableId` prop on Drawer is deprecated and no longer required."
    );
  }

  if (direction) {
    console.error(
      "Warning: The `direction` prop on Drawer is deprecated and no longer required to achieve multi-directional dragging."
    );
  }

  const id = useSafeId();

  const { ref } = useDroppable({
    id,
    type: "void",
    collisionPriority: 0, // Never collide with this, but we use it so NestedDroppablePlugin respects the Drawer
  });

  return (
    <div
      className={getClassName()}
      ref={ref}
      data-puck-dnd={id}
      data-puck-drawer
      data-puck-dnd-void
    >
      {children}
    </div>
  );
};

Drawer.Item = DrawerItem;
Drawer.Search = DrawerSearch;
