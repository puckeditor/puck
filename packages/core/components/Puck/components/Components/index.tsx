import { ReactNode, useMemo } from "react";
import { useComponentList } from "../../../../lib/use-component-list";
import { useMessage } from "../../../../lib/use-message";
import getClassNameFactory from "../../../../lib/get-class-name-factory";
import { useSafeId } from "../../../../lib/use-safe-id";
import { useAppStore } from "../../../../store";
import { ComponentList } from "../../../ComponentList";
import { SearchField } from "../../../SearchField";
import styles from "./styles.module.css";

const getClassName = getClassNameFactory("Components", styles);

/**
 * The search input for filtering components in the component list.
 */
const ComponentListSearch = () => {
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
 * The default component drawer.
 *
 * @param prop.search The search input to render for the component list.
 * @param prop.children The content rendered below the search input.
 */
const DefaultDrawer = ({
  children,
  search,
}: {
  children: ReactNode;
  search: ReactNode;
}) => (
  <div>
    <div className={getClassName("search")}>{search}</div>
    {children}
  </div>
);

export const Components = () => {
  const uniqueId = useSafeId();
  const overrides = useAppStore((s) => s.overrides);
  const isFiltering = useAppStore((s) => !!s.state.ui.componentListQuery);

  const componentList = useComponentList();

  const Wrapper = useMemo(() => {
    // DEPRECATED
    if (overrides.components) {
      console.warn(
        "The `components` override has been deprecated and renamed to `drawer`"
      );
    }
    return overrides.components || overrides.drawer || DefaultDrawer;
  }, [overrides]);

  return (
    <Wrapper search={<ComponentListSearch />}>
      {isFiltering ? (
        <ComponentList id={`__puck_filtered_${uniqueId}`} />
      ) : (
        componentList || <ComponentList id={`all_${uniqueId}`} />
      )}
    </Wrapper>
  );
};
