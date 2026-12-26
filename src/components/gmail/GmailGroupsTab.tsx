import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  FolderPlus,
  Plus,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  GMAIL_GROUP_COLORS,
  GmailContact,
  GmailEmailGroup,
  GmailMarketingService,
} from '../../services/gmailMarketingService';
import { ConfirmActionModal } from '../ConfirmActionModal';

interface GmailGroupsTabProps {
  groupsMeta: GmailEmailGroup[];
  contacts: GmailContact[];
  onGroupsChange: (groups: GmailEmailGroup[]) => void;
  onContactsChange: (contacts: GmailContact[]) => void;
  onEmailGroup: (groupName: string) => void;
  onBanner: (type: 'success' | 'error' | 'info', message: string) => void;
}

const inputCls =
  'w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-rose-500/40';
const labelCls = 'block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1';
const primaryBtnCls =
  'px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition';
const secondaryBtnCls =
  'px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition';

export const GmailGroupsTab: React.FC<GmailGroupsTabProps> = ({
  groupsMeta,
  contacts,
  onGroupsChange,
  onContactsChange,
  onEmailGroup,
  onBanner,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(GMAIL_GROUP_COLORS[0]);
  const [managingGroup, setManagingGroup] = useState<string | null>(null);
  const [memberSearch, setMemberSearch] = useState('');
  const [pendingDelete, setPendingDelete] = useState<GmailEmailGroup | null>(null);

  // Combine saved group metadata with any group names that already exist on contacts
  const allGroups = useMemo(() => {
    const byName = new Map<string, { meta?: GmailEmailGroup; name: string; color: string; count: number }>();
    byName.set('general', { name: 'General', color: '#475569', count: 0 });
    for (const g of groupsMeta) {
      byName.set(g.name.toLowerCase(), { meta: g, name: g.name, color: g.color || '#E11D48', count: 0 });
    }
    for (const c of contacts) {
      const gn = (c.group || 'General').trim() || 'General';
      const key = gn.toLowerCase();
      const existing = byName.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        byName.set(key, { name: gn, color: '#0891B2', count: 1 });
      }
    }
    return Array.from(byName.values()).sort((a, b) =>
      a.name === 'General' ? -1 : b.name === 'General' ? 1 : a.name.localeCompare(b.name)
    );
  }, [groupsMeta, contacts]);

  const filteredContacts = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) => `${c.email} ${c.name || ''} ${c.group || ''}`.toLowerCase().includes(q));
  }, [contacts, memberSearch]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setColor(GMAIL_GROUP_COLORS[groupsMeta.length % GMAIL_GROUP_COLORS.length]);
  };

  const handleSaveGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const res = GmailMarketingService.upsertGroup({
      id: editingId || undefined,
      name,
      description,
      color,
    });
    if (res.error) {
      onBanner('error', res.error);
      return;
    }
    onGroupsChange(res.groups);
    onContactsChange(res.contacts);
    onBanner('success', editingId ? `Group "${name.trim()}" updated.` : `Group "${name.trim()}" created.`);
    resetForm();
  };

  const handleEdit = (g: GmailEmailGroup) => {
    setEditingId(g.id);
    setName(g.name);
    setDescription(g.description || '');
    setColor(g.color || GMAIL_GROUP_COLORS[0]);
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    const res = GmailMarketingService.deleteGroup(pendingDelete.id);
    onGroupsChange(res.groups);
    onContactsChange(res.contacts);
    if (managingGroup === pendingDelete.name) setManagingGroup(null);
    onBanner('info', `Deleted group "${pendingDelete.name}". Its contacts were moved to General.`);
    setPendingDelete(null);
  };

  const toggleContactMembership = (contact: GmailContact, groupName: string) => {
    const currentlyIn = (contact.group || 'General').toLowerCase() === groupName.toLowerCase();
    const target = currentlyIn ? 'General' : groupName;
    const next = GmailMarketingService.assignContactsToGroup([contact.id], target);
    onContactsChange(next);
  };

  return (
    <div className="space-y-4">
      {/* Create / Edit Group Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <FolderPlus className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              {editingId ? 'Edit Email Group' : 'Create Email Group'}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Organize customers into lists like VIP Customers, Weekend Shoppers, or Wholesale Buyers for bulk and scheduled emails.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveGroup} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-4">
            <label className={labelCls}>Group Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Weekend Shoppers"
              className={inputCls}
            />
          </div>
          <div className="sm:col-span-4">
            <label className={labelCls}>Description (Optional)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Customers who receive weekend deals"
              className={inputCls}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Color</label>
            <div className="flex items-center gap-1 h-[34px]">
              {GMAIL_GROUP_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  aria-label={`Choose color ${hex}`}
                  className={`w-5 h-5 rounded-full cursor-pointer transition ${
                    color === hex ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white scale-110' : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
          <div className="sm:col-span-2 flex items-end gap-1.5">
            <button type="submit" className={`${primaryBtnCls} flex-1`}>
              {editingId ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{editingId ? 'Save' : 'Create'}</span>
            </button>
            {editingId && (
              <button type="button" onClick={resetForm} className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Groups List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {allGroups.map((g) => (
          <div
            key={g.name}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className="w-3.5 h-3.5 rounded-full mt-1 shrink-0"
                  style={{ backgroundColor: g.color }}
                />
                <div className="min-w-0">
                  <div className="text-sm font-black text-slate-900 dark:text-white truncate">{g.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {g.meta?.description || (g.name === 'General' ? 'Default group for all ungrouped emails' : 'Custom email list')}
                  </div>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300 tabular-nums shrink-0">
                {g.count} email{g.count === 1 ? '' : 's'}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setManagingGroup(managingGroup === g.name ? null : g.name);
                    setMemberSearch('');
                  }}
                  className={secondaryBtnCls}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{managingGroup === g.name ? 'Done' : 'Members'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onEmailGroup(g.name)}
                  className={primaryBtnCls}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Email Group</span>
                </button>
              </div>
              {g.meta && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleEdit(g.meta!)}
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    aria-label={`Edit ${g.name}`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(g.meta!)}
                    className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    aria-label={`Delete ${g.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Assign Members Drawer */}
      {managingGroup && (
        <div className="bg-white dark:bg-slate-900 border-2 border-rose-500/40 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-black text-slate-900 dark:text-white">
                Manage Members — {managingGroup}
              </h4>
              <p className="text-[11px] text-slate-500">
                Check saved email contacts to move them into <strong>{managingGroup}</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setManagingGroup(null)}
              className={secondaryBtnCls}
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="Search contacts by name or email..."
              className={`${inputCls} pl-8`}
            />
          </div>

          {contacts.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-4">
              No saved emails yet. Add emails under <strong>Contacts &amp; CSV</strong> first.
            </p>
          ) : (
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
              {filteredContacts.map((c) => {
                const inGroup = (c.group || 'General').toLowerCase() === managingGroup.toLowerCase();
                return (
                  <label
                    key={c.id}
                    className="flex items-center justify-between gap-2 p-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={inGroup}
                        onChange={() => toggleContactMembership(c, managingGroup)}
                        className="w-4 h-4 accent-rose-600 rounded"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {c.email}
                        </div>
                        <div className="text-[10.5px] text-slate-500 truncate">
                          {c.name || 'No name'} · Currently in: {c.group || 'General'}
                        </div>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(pendingDelete)}
        title={`Delete group "${pendingDelete?.name}"?`}
        message="Your saved email addresses will NOT be deleted — they will simply be moved to the General group."
        confirmLabel="Delete Group"
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
