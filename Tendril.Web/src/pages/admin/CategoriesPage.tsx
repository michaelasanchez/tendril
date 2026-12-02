// src/pages/CategoriesPage.tsx
import React, { useEffect, useState } from 'react';
import { Card, Form, Table } from 'react-bootstrap';
import { CategoriesApi } from '../../api/categories';
import { SquareButton as Button } from '../../components/button';
import { FormInput, FormSelect } from '../../components/form';
import { Icon } from '../../components/Icon';
import { cardStyles, formStyles, pageStyles, tableStyles } from '../../styles';
import type { Category } from '../../types/api';

export const CategoriesPage: React.FC = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [editing, setEditing] = useState<Partial<Category>>({});
  const [isNew, setIsNew] = useState(false);
  const [collapsedCategoryIds, setCollapsedCategoryIds] = useState<Set<string>>(
    () => new Set(),
  );

  const load = async () => {
    const data = await CategoriesApi.getAll();
    setCategories(
      data.sort((a, b) =>
        a.name.replace('The ', '').localeCompare(b.name.replace('The ', '')),
      ),
    );
  };

  useEffect(() => {
    void load();
  }, []);

  const startNew = () => {
    setIsNew(true);
    setEditing({ name: '', description: '', parentId: null });
  };

  const startEdit = (v: Category) => {
    setIsNew(false);
    setEditing({ ...v });
  };

  const cancel = () => {
    setEditing({});
    setIsNew(false);
  };

  const save = async () => {
    if (!editing.name?.trim()) return;
    if (isNew) {
      await CategoriesApi.create({
        name: editing.name,
        description: editing.description ?? '',
        parentId: editing.parentId ?? null,
      });
    } else if (editing.id) {
      await CategoriesApi.update(editing.id, {
        name: editing.name,
        description: editing.description ?? '',
        parentId: editing.parentId ?? null,
      });
    }
    await load();
    cancel();
  };

  const remove = async (v: Category) => {
    if (!window.confirm(`Delete category "${v.name}"?`)) return;
    await CategoriesApi.delete(v.id);
    await load();
  };

  const descendantIds = new Set<string>();
  const descendantsToVisit = editing.id ? [editing.id] : [];
  while (descendantsToVisit.length > 0) {
    const parentId = descendantsToVisit.pop();
    if (parentId === undefined) continue;

    for (const category of categories) {
      if (category.parentId === parentId && !descendantIds.has(category.id)) {
        descendantIds.add(category.id);
        descendantsToVisit.push(category.id);
      }
    }
  }

  const parentOptions = [
    { value: '', label: 'None' },
    ...categories
      .filter(
        (category) =>
          category.id !== editing.id && !descendantIds.has(category.id),
      )
      .map((category) => ({ value: category.id, label: category.name })),
  ];

  const categoriesById = new Map(
    categories.map((category) => [category.id, category]),
  );
  const childrenByParent = new Map<string, Category[]>();
  for (const category of categories) {
    if (!category.parentId) continue;

    const children = childrenByParent.get(category.parentId) ?? [];
    children.push(category);
    childrenByParent.set(category.parentId, children);
  }

  const roots = categories.filter(
    (category) =>
      !category.parentId || !categoriesById.has(category.parentId),
  );
  const rootedCategoryIds = new Set<string>();
  const markRootedCategories = (category: Category) => {
    if (rootedCategoryIds.has(category.id)) return;
    rootedCategoryIds.add(category.id);
    for (const child of childrenByParent.get(category.id) ?? []) {
      markRootedCategories(child);
    }
  };
  roots.forEach(markRootedCategories);
  roots.push(
    ...categories.filter((category) => !rootedCategoryIds.has(category.id)),
  );

  const visibleCategories: {
    category: Category;
    depth: number;
    hasChildren: boolean;
  }[] = [];
  const visitedCategoryIds = new Set<string>();
  const addVisibleCategory = (category: Category, depth: number) => {
    if (visitedCategoryIds.has(category.id)) return;
    visitedCategoryIds.add(category.id);

    const children = childrenByParent.get(category.id) ?? [];
    visibleCategories.push({ category, depth, hasChildren: children.length > 0 });
    if (collapsedCategoryIds.has(category.id)) return;

    children.forEach((child) => addVisibleCategory(child, depth + 1));
  };
  roots.forEach((root) => addVisibleCategory(root, 0));

  return (
    <section>
      <div className={pageStyles.pageHeader}>
        <h2>Categories</h2>
        <Button onClick={startNew}>New Category</Button>
      </div>

      <Table className={tableStyles.Table} hover responsive>
        <thead>
          <tr>
            <th>Name</th>
            <th>Description</th>
            <th>Events</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {visibleCategories.map(({ category, depth, hasChildren }) => (
            <tr key={category.id}>
              <td>
                <div style={{ alignItems: 'center', display: 'flex' }}>
                  <span style={{ paddingLeft: `${depth * 1.25}rem` }} />
                  {hasChildren ? (
                    <button
                      type="button"
                      aria-label={`${
                        collapsedCategoryIds.has(category.id)
                          ? 'Expand'
                          : 'Collapse'
                      } ${category.name}`}
                      aria-expanded={!collapsedCategoryIds.has(category.id)}
                      className="btn btn-link p-0 me-2"
                      onClick={() =>
                        setCollapsedCategoryIds((current) => {
                          const next = new Set(current);
                          if (next.has(category.id)) next.delete(category.id);
                          else next.add(category.id);
                          return next;
                        })
                      }
                    >
                      <Icon
                        name={
                          collapsedCategoryIds.has(category.id) ? 'down' : 'up'
                        }
                      />
                    </button>
                  ) : (
                    <span className="me-2" style={{ width: 16 }} />
                  )}
                  {category.name}
                </div>
              </td>
              <td>{category.description}</td>
              <td>{category.eventCount}</td>
              <td className={tableStyles.TableActions}>
                <div>
                  <Button onClick={() => startEdit(category)}>
                    <Icon name="edit" />
                  </Button>
                  <Button onClick={() => remove(category)}>
                    <Icon name="remove" />
                  </Button>
                </div>
              </td>
            </tr>
          ))}
          {categories.length === 0 && (
            <tr>
              <td colSpan={4}>No categories yet.</td>
            </tr>
          )}
        </tbody>
      </Table>

      {editing.name !== undefined && (
        <Card className={cardStyles.BgCard}>
          <Card.Body>
            <h3>{isNew ? 'New Category' : 'Edit Category'}</h3>
            <Form className={formStyles.form}>
              <FormInput
                label="Name"
                autoFocus
                value={editing.name ?? ''}
                onChange={(name) => setEditing({ ...editing, name })}
              />
              <FormSelect
                label="Parent Category"
                value={editing.parentId ?? ''}
                options={parentOptions}
                onChange={(parentId) =>
                  setEditing({ ...editing, parentId: parentId || null })
                }
              />
              <FormInput
                label="Description"
                value={editing.description ?? ''}
                onChange={(description) =>
                  setEditing({ ...editing, description })
                }
              />
              <div className={formStyles.buttonRow}>
                <Button variant="primary" onClick={save}>
                  Save
                </Button>
                <Button onClick={cancel}>Cancel</Button>
              </div>
            </Form>
          </Card.Body>
        </Card>
      )}
    </section>
  );
};

export default CategoriesPage;
