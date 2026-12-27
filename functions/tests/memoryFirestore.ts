// Behavior-test double only: does not model Firestore contention or security rules.
export function memoryFirestore() {
  const records = new Map<string, Record<string, any>>();
  let next = 0;
  const snapshot = (ref: any) => ({
    id: ref.id,
    ref,
    exists: records.has(ref.path),
    data: () => records.get(ref.path),
    get: (key: string) => records.get(ref.path)?.[key],
  });
  const doc = (path: string): any => ({
    path,
    id: path.split("/").at(-1),
    get: async () => snapshot(doc(path)),
    set: async (value: any, options?: any) => {
      records.set(path, options?.merge ? { ...records.get(path), ...value } : value);
    },
    update: async (value: any) => {
      if (!records.has(path)) throw new Error("Missing document");
      records.set(path, { ...records.get(path), ...value });
    },
  });
  const query = (
    collection: string,
    filters: [string, string, any][] = [],
    maximum = Infinity,
  ): any => ({
    doc: (id = `generated_${++next}`) => doc(`${collection}/${id}`),
    where: (field: string, op: string, value: any) =>
      query(collection, [...filters, [field, op, value]], maximum),
    limit: (value: number) => query(collection, filters, value),
    get: async () => {
      const docs = [...records.keys()]
        .filter(
          (path) =>
            path.split("/")[0] === collection &&
            filters.every(([field, op, value]) => {
              const current = records.get(path)?.[field];
              return op === "=="
                ? current === value
                : op === "<="
                  ? current?.toMillis() <= value.toMillis()
                  : false;
            }),
        )
        .slice(0, maximum)
        .map((path) => snapshot(doc(path)));
      return { docs, size: docs.length, empty: docs.length === 0 };
    },
  });
  return {
    records,
    doc,
    collection: query,
    batch: () => {
      const writes: (() => void)[] = [];
      return {
        set: (ref: any, data: any, options?: any) => {
          writes.push(() =>
            records.set(ref.path, options?.merge ? { ...records.get(ref.path), ...data } : data),
          );
        },
        update: (ref: any, data: any) => {
          writes.push(() => {
            if (!records.has(ref.path)) throw new Error("Missing document");
            records.set(ref.path, { ...records.get(ref.path), ...data });
          });
        },
        delete: (ref: any) => {
          writes.push(() => records.delete(ref.path));
        },
        commit: async () => {
          writes.forEach((write) => write());
        },
      };
    },
    runTransaction: async <T>(callback: (tx: any) => Promise<T>) => {
      const writes: (() => void)[] = [];
      const tx = {
        get: async (ref: any) => {
          if (writes.length) throw new Error("Read after write");
          if (typeof ref?.get === "function" && !ref?.path) return ref.get();
          return snapshot(ref);
        },
        set: (ref: any, data: any, options?: any) => {
          writes.push(() =>
            records.set(ref.path, options?.merge ? { ...records.get(ref.path), ...data } : data),
          );
        },
        create: (ref: any, data: any) => {
          if (records.has(ref.path)) throw new Error("Already exists");
          writes.push(() => records.set(ref.path, data));
        },
        update: (ref: any, data: any) => {
          if (!records.has(ref.path)) throw new Error("Missing document");
          writes.push(() => records.set(ref.path, { ...records.get(ref.path), ...data }));
        },
      };
      const result = await callback(tx);
      writes.forEach((write) => write());
      return result;
    },
  };
}
