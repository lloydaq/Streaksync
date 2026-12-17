// Custom scalar types (Module 4). LocalDate is the textbook's GraphQLDate, adapted to calendar days.
import { GraphQLScalarType, Kind, GraphQLError } from 'graphql';
import { isLocalDate } from '../../../shared/dates.js';

export const LocalDate = new GraphQLScalarType({
  name: 'LocalDate',
  description: 'A calendar day, YYYY-MM-DD',
  serialize: (value) => value, // stored as a string already
  parseValue(value) { // from query variables
    if (!isLocalDate(value)) throw new GraphQLError(`Not a valid date: ${value}`, { extensions: { code: 'BAD_USER_INPUT' } });
    return value;
  },
  parseLiteral(ast) { // from inline query text
    if (ast.kind !== Kind.STRING || !isLocalDate(ast.value)) {
      throw new GraphQLError('Dates must look like 2026-12-17', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    return ast.value;
  },
});

export const DateTime = new GraphQLScalarType({
  name: 'DateTime',
  description: 'ISO 8601 instant',
  serialize: (value) => (value instanceof Date ? value.toISOString() : new Date(value).toISOString()),
  parseValue(value) {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) throw new GraphQLError(`Not a valid DateTime: ${value}`, { extensions: { code: 'BAD_USER_INPUT' } });
    return d;
  },
  parseLiteral(ast) {
    const d = ast.kind === Kind.STRING ? new Date(ast.value) : new Date(NaN);
    if (Number.isNaN(d.getTime())) throw new GraphQLError('Not a valid DateTime', { extensions: { code: 'BAD_USER_INPUT' } });
    return d;
  },
});
