import type { ViewStyle } from 'react-native';


import type { IconName } from './Icon';
import { MessageState, type MessageStateAction } from './MessageState';

export type EmptyStateProps = {
  icon?: IconName;
  title: string;
  /** Say what would fill this space and how to put something here. */
  description?: string;
  action?: MessageStateAction;
  fill?: boolean;
  style?: ViewStyle;
};

/**
 * Nothing-here state. Neutral and compact by design: an empty list is not a
 * problem, so it gets a small grey glyph, one line, a hint and a quiet outline
 * button rather than a filled call to action shouting from inside a card.
 */
export function EmptyState({
  icon = 'inbox',
  title,
  description,
  action,
  fill,
  style,
}: EmptyStateProps) {
  return (
    <MessageState
      icon={icon}
      title={title}
      description={description}
      action={action ? { ...action, variant: action.variant ?? 'secondary' } : undefined}
      fill={fill}
      style={style}
    />
  );
}
