// The About API from the textbook: one query and one mutation.
import { GraphQLError } from 'graphql';
import { getAbout, setAbout } from '../../repos/meta.js';

export const about = () => getAbout();

export async function setAboutMessage(_parent, { message }, ctx) {
  if (!ctx.user) throw new GraphQLError('Sign in first', { extensions: { code: 'UNAUTHENTICATED' } });
  const trimmed = message.trim();
  if (trimmed.length < 1 || trimmed.length > 200) {
    throw new GraphQLError('The message must be 1 to 200 characters', {
      extensions: { code: 'BAD_USER_INPUT', fields: { message: 'Use 1 to 200 characters' } },
    });
  }
  return setAbout(trimmed);
}
