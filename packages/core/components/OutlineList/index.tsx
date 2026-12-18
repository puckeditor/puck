import styles from "./styles.module.css";
import getClassNameFactory from "../../lib/get-class-name-factory";
import { ReactNode, SyntheticEvent } from "react";

const getClassName = getClassNameFactory("OutlineList", styles);
const getClassNameItem = getClassNameFactory("OutlineListItem", styles);

export const OutlineList = ({ children }: { children: ReactNode }) => {
  return <ul className={getClassName()}>{children}</ul>;
};

const OutlineListClickable = ({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: (e: SyntheticEvent) => void;
}) => (
  <button
    type="button"
    className={getClassNameItem({ clickable: true })}
    onClick={onClick}
  >
    {children}
  </button>
);

const OutlineListItem = ({ children }: { children: ReactNode }) => {
  return <li className={getClassNameItem()}>{children}</li>;
};

OutlineList.Clickable = OutlineListClickable;
OutlineList.Item = OutlineListItem;
