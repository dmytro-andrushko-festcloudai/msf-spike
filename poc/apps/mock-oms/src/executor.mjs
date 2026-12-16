import { parse, Kind } from 'graphql';
import { RELATIONS, TABLES } from './schema.mjs';

const TENANT_ID = 1;

function value(node, variables) {
  switch (node.kind) {
    case Kind.VARIABLE:
      return variables?.[node.name.value];
    case Kind.INT:
      return Number(node.value);
    case Kind.FLOAT:
      return Number(node.value);
    case Kind.STRING:
    case Kind.ENUM:
      return node.value;
    case Kind.BOOLEAN:
      return node.value;
    case Kind.NULL:
      return null;
    case Kind.LIST:
      return node.values.map((item) => value(item, variables));
    case Kind.OBJECT:
      return Object.fromEntries(node.fields.map((field) => [field.name.value, value(field.value, variables)]));
    default:
      return undefined;
  }
}

function args(field, variables) {
  return Object.fromEntries((field.arguments ?? []).map((arg) => [arg.name.value, value(arg.value, variables)]));
}

const like = (text, pattern, insensitive) => {
  const source = String(pattern).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');

  return new RegExp(`^${source}$`, insensitive ? 'is' : 's').test(String(text ?? ''));
};

const OPERATORS = {
  _eq: (a, b) => a === b,
  _neq: (a, b) => a !== b,
  _gt: (a, b) => a > b,
  _gte: (a, b) => a >= b,
  _lt: (a, b) => a < b,
  _lte: (a, b) => a <= b,
  _in: (a, b) => b.includes(a),
  _nin: (a, b) => !b.includes(a),
  _like: (a, b) => like(a, b, false),
  _ilike: (a, b) => like(a, b, true),
  _is_null: (a, b) => (a === null || a === undefined) === b,
};

function matches(row, where) {
  if (!where) return true;

  return Object.entries(where).every(([key, condition]) => {
    if (key === '_and') return condition.every((part) => matches(row, part));
    if (key === '_or') return condition.some((part) => matches(row, part));
    if (key === '_not') return !matches(row, condition);

    return Object.entries(condition ?? {}).every(([operator, expected]) => {
      const test = OPERATORS[operator];

      if (!test) throw new Error(`unsupported operator ${operator}`);

      return test(row[key], expected);
    });
  });
}

function ordered(rows, orderBy) {
  const list = (Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : []).flatMap((entry) => Object.entries(entry));

  if (!list.length) return rows;

  return [...rows].sort((a, b) => {
    for (const [key, direction] of list) {
      const x = a[key] ?? '';
      const y = b[key] ?? '';

      if (x === y) continue;

      const result = x > y ? 1 : -1;

      return String(direction).startsWith('desc') ? -result : result;
    }

    return 0;
  });
}

export function createExecutor(store) {
  function select(table, selections, row, variables) {
    const out = {};

    for (const selection of selections) {
      if (selection.kind !== Kind.FIELD) continue;

      const name = selection.name.value;
      const alias = selection.alias?.value ?? name;
      const relations = RELATIONS[table] ?? {};
      const aggregate = name.endsWith('_aggregate') ? relations[name.slice(0, -'_aggregate'.length)] : undefined;
      const relation = relations[name];

      if (aggregate) {
        const children = store.rows(aggregate.table).filter((child) => child[aggregate.remote] === row[aggregate.local]);

        out[alias] = { aggregate: { count: children.length } };
      } else if (relation) {
        const children = store.rows(relation.table).filter((child) => child[relation.remote] === row[relation.local]);

        out[alias] = relation.kind === 'array'
          ? children.map((child) => select(relation.table, selection.selectionSet.selections, child, variables))
          : children[0] ? select(relation.table, selection.selectionSet.selections, children[0], variables) : null;
      } else if (selection.selectionSet) {
        out[alias] = row[name] ?? null;
      } else {
        out[alias] = row[name] ?? null;
      }
    }

    return out;
  }

  function query(table, field, variables) {
    const a = args(field, variables);
    let rows = ordered(store.rows(table).filter((row) => matches(row, a.where)), a.order_by);

    if (a.distinct_on) {
      const keys = [].concat(a.distinct_on);
      const seen = new Set();

      rows = rows.filter((row) => {
        const key = JSON.stringify(keys.map((item) => row[item]));

        return seen.has(key) ? false : (seen.add(key), true);
      });
    }

    return { rows, a };
  }

  function insertRow(table, input) {
    const row = { fcp_id: store.newId(), tenant_id: TENANT_ID, audit_created_at: new Date().toISOString(), ...input };
    const relations = RELATIONS[table] ?? {};
    const nested = [];

    for (const [key, spec] of Object.entries(relations)) {
      if (spec.kind === 'array' && row[key]) {
        nested.push([spec, row[key].data ?? []]);
        delete row[key];
      }
    }

    if (table === 'product_categories' && !row.product_category_fcp_id) row.product_category_fcp_id = row.fcp_id;

    store.rows(table).push(row);

    for (const [spec, children] of nested) {
      for (const child of children) insertRow(spec.table, { ...child, [spec.remote]: row[spec.local] });
    }

    return row;
  }

  function run(field, variables) {
    const name = field.name.value;
    const sub = field.selectionSet?.selections ?? [];
    const insertOne = name.match(/^insert_(.+)_one$/);
    const insertMany = name.match(/^insert_(.+)$/);
    const updatePk = name.match(/^update_(.+)_by_pk$/);
    const deletePk = name.match(/^delete_(.+)_by_pk$/);
    const aggregate = name.match(/^(.+)_aggregate$/);
    const byPk = name.match(/^(.+)_by_pk$/);

    if (insertOne && TABLES[insertOne[1]]) {
      const table = TABLES[insertOne[1]];

      return select(table, sub, insertRow(table, args(field, variables).object), variables);
    }

    if (updatePk && TABLES[updatePk[1]]) {
      const table = TABLES[updatePk[1]];
      const a = args(field, variables);
      const row = store.rows(table).find((item) => item.fcp_id === a.pk_columns?.fcp_id);

      if (!row) return null;

      Object.assign(row, a._set, { audit_updated_at: new Date().toISOString() });

      return select(table, sub, row, variables);
    }

    if (deletePk && TABLES[deletePk[1]]) {
      const table = TABLES[deletePk[1]];
      const a = args(field, variables);
      const rows = store.rows(table);
      const index = rows.findIndex((item) => item.fcp_id === a.fcp_id);

      if (index < 0) return null;

      const [row] = rows.splice(index, 1);

      return select(table, sub, row, variables);
    }

    if (insertMany && TABLES[insertMany[1]]) {
      const table = TABLES[insertMany[1]];
      const rows = (args(field, variables).objects ?? []).map((input) => insertRow(table, input));

      return { affected_rows: rows.length, returning: rows.map((row) => select(table, sub.find((s) => s.name.value === 'returning')?.selectionSet.selections ?? [], row, variables)) };
    }

    if (aggregate && TABLES[aggregate[1]]) {
      return { aggregate: { count: query(TABLES[aggregate[1]], field, variables).rows.length } };
    }

    if (byPk && TABLES[byPk[1]]) {
      const table = TABLES[byPk[1]];
      const a = args(field, variables);
      const row = store.rows(table).find((item) => item.fcp_id === (a.fcp_id ?? a.pk_columns?.fcp_id));

      return row ? select(table, sub, row, variables) : null;
    }

    if (TABLES[name]) {
      const table = TABLES[name];
      const { rows, a } = query(table, field, variables);
      const start = a.offset ?? 0;
      const page = rows.slice(start, a.limit == null ? undefined : start + a.limit);

      return page.map((row) => select(table, sub, row, variables));
    }

    throw new Error(`field '${name}' not found in type: 'query_root'`);
  }

  return function execute({ query: text, variables }) {
    try {
      const document = parse(text);
      const operation = document.definitions.find((item) => item.kind === Kind.OPERATION_DEFINITION);
      const data = {};

      for (const field of operation.selectionSet.selections) {
        data[field.alias?.value ?? field.name.value] = run(field, variables ?? {});
      }

      if (operation.operation === 'mutation') store.save();

      return { data };
    } catch (error) {
      return { errors: [{ message: error.message, extensions: { code: 'mock-error' } }] };
    }
  };
}
