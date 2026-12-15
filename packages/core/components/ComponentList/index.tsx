import styles from "./styles.module.css";
import getClassNameFactory from "../../lib/get-class-name-factory";
import { ReactNode, useEffect } from "react";
import { useAppStore } from "../../store";
import { useMessage } from "../../lib/use-message";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Drawer } from "../Drawer";
import { UiState } from "../../types";

const getClassName = getClassNameFactory("ComponentList", styles);

/**
 * Check if a component should be visible in the list.
 *
 * @param name The name of the component to check for.
 * @param componentList The component categories.
 * @returns A boolean indicating whether the component should be visible in the list.
 */
const isVisibleComponent = (
  name: string,
  componentList: UiState["componentList"]
) => {
  const catsWithComponent = Object.values(componentList).filter((category) =>
    category.components?.includes(name)
  );

  if (catsWithComponent.length > 0) {
    // Check if any of the defined categories containing the component are visible
    return catsWithComponent.some((category) => category.visible !== false);
  }

  // Check if the "other" category has the component and is visible
  // ("other" includes all components if not defined)
  return (
    !componentList.other?.components && componentList.other?.visible !== false
  );
};

const ComponentListItem = ({
  name,
  label,
}: {
  name: string;
  label?: string;
  index?: number; // TODO deprecate
}) => {
  const overrides = useAppStore((s) => s.overrides);
  const canInsert = useAppStore(
    (s) =>
      s.permissions.getPermissions({
        type: name,
      }).insert
  );

  // DEPRECATED
  useEffect(() => {
    if (overrides.componentItem) {
      console.warn(
        "The `componentItem` override has been deprecated and renamed to `drawerItem`"
      );
    }
  }, [overrides]);

  return (
    <Drawer.Item label={label} name={name} isDragDisabled={!canInsert}>
      {overrides.componentItem ?? overrides.drawerItem}
    </Drawer.Item>
  );
};

const ComponentList = ({
  children,
  title,
  id,
}: {
  id: string;
  children?: ReactNode;
  title?: string;
}) => {
  const config = useAppStore((s) => s.config);
  const setUi = useAppStore((s) => s.setUi);
  const componentList = useAppStore((s) => s.state.ui.componentList);
  const searchComponentQuery = useAppStore(
    (s) => s.state.ui.componentListQuery ?? ""
  ).toLowerCase();

  const { expanded = true } = componentList[id] || {};

  const contentId = `puck-drawer-category-${id}`;

  const collapseTitle = useMessage("drawer-category-collapse", {
    title: title ?? "",
  });
  const expandTitle = useMessage("drawer-category-expand", {
    title: title ?? "",
  });

  return (
    <div className={getClassName({ isExpanded: expanded })}>
      {title && (
        <button
          type="button"
          className={getClassName("title")}
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={() =>
            setUi({
              componentList: {
                ...componentList,
                [id]: {
                  ...componentList[id],
                  expanded: !expanded,
                },
              },
            })
          }
          title={expanded ? collapseTitle : expandTitle}
        >
          <div>{title}</div>
          <div className={getClassName("titleIcon")}>
            {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </div>
        </button>
      )}
      <div className={getClassName("content")} id={contentId}>
        <Drawer>
          {children ||
            Object.keys(config.components).map((componentKey) => {
              const label =
                config.components[componentKey]?.label ?? componentKey;

              const matchesQuery = label
                .toLowerCase()
                .includes(searchComponentQuery);

              if (
                !matchesQuery ||
                !isVisibleComponent(componentKey, componentList)
              ) {
                return null;
              }

              return (
                <ComponentListItem
                  key={componentKey}
                  label={label}
                  name={componentKey}
                />
              );
            })}
        </Drawer>
      </div>
    </div>
  );
};

ComponentList.Item = ComponentListItem;

export { ComponentList };
