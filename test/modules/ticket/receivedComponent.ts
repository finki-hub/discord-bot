import {
  ActionRow,
  type APIMessageTopLevelComponent,
  ComponentType,
  ContainerComponent,
  type TopLevelComponent,
} from 'discord.js';

// The component as discord.js gives it on a message read back from Discord. Its
// types keep the constructors private.
export const receivedComponent = (
  data: APIMessageTopLevelComponent,
): TopLevelComponent =>
  Reflect.construct(
    data.type === ComponentType.Container ? ContainerComponent : ActionRow,
    [data],
  ) as TopLevelComponent;
