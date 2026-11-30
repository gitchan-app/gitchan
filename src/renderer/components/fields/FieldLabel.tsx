import type { FC } from 'react';

export interface FieldLabelProps {
  name: string;
  label: string;
  /**
   * Optional DOM id. Needed when the label also names a group of controls (a
   * `ButtonGroup`, for example) via `aria-labelledby`.
   */
  id?: string;
}

export const FieldLabel: FC<FieldLabelProps> = (props: FieldLabelProps) => {
  return (
    <label
      className={'mr-1 font-medium cursor-pointer'}
      htmlFor={props.name}
      id={props.id}
    >
      {props.label}
    </label>
  );
};
