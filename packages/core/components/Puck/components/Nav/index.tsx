import styles from "./styles.module.css";
import { ReactNode, useState } from "react";

import type { TabProps } from "../../../Tabs";
import { useKeyboardTabs } from "../../../Tabs";

import { getClassNameFactory } from "../../../../lib";
import { useWatchMediaQuery } from "../../../../lib/use-watch-media-query";

const getClassName = getClassNameFactory("Nav", styles);
const getClassNameItem = getClassNameFactory("NavItem", styles);

type MenuItemProps = {
  label: string;
  id: string;
  panelId: string;
  icon?: ReactNode;
  isActive?: boolean;
  isSelected?: boolean;
  mobileOnly?: boolean;
  desktopOnly?: boolean;
  tabProps: TabProps;
};

export const NavItem = ({
  label,
  id,
  panelId,
  icon,
  isActive,
  mobileOnly,
  desktopOnly,
  tabProps,
}: MenuItemProps) => {
  return (
    <li
      role="presentation"
      className={getClassNameItem({
        active: isActive,
        mobileOnly,
        desktopOnly,
      })}
    >
      <button
        type="button"
        role="tab"
        id={id}
        aria-selected={isActive}
        aria-controls={panelId}
        className={getClassNameItem("link")}
        {...tabProps}
      >
        {icon && <span className={getClassNameItem("linkIcon")}>{icon}</span>}
        <span className={getClassNameItem("linkLabel")}>{label}</span>
      </button>
    </li>
  );
};

export type NavItem = Omit<MenuItemProps, "tabProps"> & {
  onClick: () => void;
};

export const Nav = ({
  items,
  label,
  mobileActions,
}: {
  items: Record<string, NavItem>;
  label: string;
  mobileActions?: ReactNode;
}) => {
  const [isDesktopDisplay, setIsDesktopDisplay] = useState(false);

  useWatchMediaQuery("(min-width: 638px)", setIsDesktopDisplay);

  const itemKeys = Object.keys(items);

  const { getListProps, getTabProps } = useKeyboardTabs({
    count: itemKeys.length,
    orientation: isDesktopDisplay ? "vertical" : "horizontal",
    activeIndex: itemKeys.findIndex((key) => items[key].isSelected),
    mode: "manual",
    onSelectTab: (index) => {
      const itemKey = itemKeys[index];

      items[itemKey].onClick();
    },
    // Mirrors the NavItem CSS: mobileOnly hides on desktop unless also desktopOnly, desktopOnly hides on mobile
    isHidden: (index) => {
      const { mobileOnly, desktopOnly } = items[itemKeys[index]];

      return isDesktopDisplay ? !!mobileOnly && !desktopOnly : !!desktopOnly;
    },
  });

  return (
    <nav className={getClassName()}>
      <ul
        role="tablist"
        aria-label={label}
        className={getClassName("list")}
        {...getListProps()}
      >
        {itemKeys.map((key, index) => (
          <NavItem key={key} {...items[key]} tabProps={getTabProps(index)} />
        ))}
      </ul>
      {mobileActions && (
        <div className={getClassName("mobileActions")}>{mobileActions}</div>
      )}
    </nav>
  );
};
