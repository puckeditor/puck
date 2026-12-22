import { useMemo } from "react";

import getClassNameFactory from "../../../../lib/get-class-name-factory";

import { Drawer } from "../../../Drawer";
import { ComponentList } from "../../../ComponentList";

import { useAppStore } from "../../../../store";
import { useComponentList } from "../../../../lib/use-component-list";
import { useSafeId } from "../../../../lib/use-safe-id";

import styles from "./styles.module.css";

const getClassName = getClassNameFactory("Components", styles);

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
      <Drawer.Search className={getClassName("search")} />
      {isFiltering ? (
        <ComponentList id={`__puck_filtered_${uniqueId}`} />
      ) : (
        componentList || <ComponentList id={`all_${uniqueId}`} />
      )}
    </Wrapper>
  );
};
