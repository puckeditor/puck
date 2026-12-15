import { useMemo } from "react";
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
 * The component list search bar.
 */
const DrawerSearch = () => {
  const SearchOverride = useAppStore((s) => s.overrides.drawerSearch);

  // Hide the search if the override is null
  if (SearchOverride === null) return null;

  const search = SearchOverride ? (
    <SearchOverride>
      <ComponentListSearch />
    </SearchOverride>
  ) : (
    <ComponentListSearch />
  );

  return <div className={getClassName("search")}>{search}</div>;
};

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
    return overrides.components || overrides.drawer || "div";
  }, [overrides]);

  return (
    <Wrapper>
      <DrawerSearch />
      {isFiltering ? (
        <ComponentList id={`__puck_filtered_${uniqueId}`} />
      ) : (
        componentList || <ComponentList id={`all_${uniqueId}`} />
      )}
    </Wrapper>
  );
};
