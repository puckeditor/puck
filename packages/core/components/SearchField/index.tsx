import { Search } from "lucide-react";
import getClassNameFactory from "../../lib/get-class-name-factory";
import styles from "./styles.module.css";

const getClassName = getClassNameFactory("SearchField", styles);

/**
 * A search field
 *
 * @param param.value The current value of the search input.
 * @param param.onChange The callback called when the input changes.
 * @param param.label The label text (for accessibility) for the search input.
 * @param param.placeholder The placeholder text for the search input.
 */
export const SearchField = ({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
}) => (
  <label className={getClassName()}>
    <Search className={getClassName("icon")} aria-hidden />
    <input
      className={getClassName("input")}
      type="search"
      value={value}
      placeholder={placeholder}
      aria-label={label}
      onChange={(e) => onChange(e.currentTarget.value)}
    />
  </label>
);
