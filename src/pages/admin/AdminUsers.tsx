import React, { useEffect, useMemo, useState } from 'react';
import { Search, Users, ShieldCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { countryName, countryFlag } from '../../lib/countries';
import { Avatar, SectionHeading } from '../../components/ui/Widgets';
import { Badge, StatusPill } from '../../components/ui/Badge';
import { EmptyState, LoadingBlock } from '../../components/ui/Feedback';
import type { Profile } from '../../types';

export default function AdminUsers() {
  const { t } = useI18n();
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [role, setRole] = useState('all');

  useEffect(() => {
    let cancelled = false;
    api.profile
      .listAll()
      .then((list) => {
        if (!cancelled) setUsers(list);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return users.filter((u) => {
      if (role !== 'all' && u.role !== role) return false;
      if (!needle) return true;
      return (
        u.username.toLowerCase().includes(needle) ||
        u.display_name.toLowerCase().includes(needle)
      );
    });
  }, [users, q, role]);

  if (loading) return <LoadingBlock />;

  return (
    <div>
      <SectionHeading
        title={t('admin.users')}
        subtitle={`${users.length} registered account(s)`}
      />

      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search username or name…"
            className="input pl-10"
            aria-label="Search users"
          />
        </div>
        <div className="flex gap-1.5">
          {['all', 'buyer', 'seller', 'admin'].map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setRole(option)}
              className={`chip ${role === option ? 'chip-active' : ''}`}
            >
              {option === 'all' ? t('common.all') : option}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title={t('common.noResults')} subtitle={t('common.tryAgain')} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-app min-w-[720px]">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>{t('common.country')}</th>
                <th>Seller status</th>
                <th>Sales</th>
                <th>Rating</th>
                <th>{t('common.date')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((user) => (
                <tr key={user.id}>
                  <td>
                    <span className="flex items-center gap-2.5">
                      <Avatar
                        name={user.display_name || user.username}
                        url={user.avatar_url}
                        size="sm"
                        verified={user.is_verified}
                      />
                      <span>
                        <span className="block text-sm font-semibold text-white">
                          {user.display_name || user.username}
                        </span>
                        <span className="block text-xs text-ink-500">@{user.username}</span>
                      </span>
                    </span>
                  </td>
                  <td>
                    <Badge tone={user.role === 'admin' ? 'gold' : user.role === 'seller' ? 'volt' : 'neutral'}>
                      {user.role === 'admin' && <ShieldCheck className="h-3 w-3" />}
                      {user.role}
                    </Badge>
                  </td>
                  <td className="text-ink-300">
                    {countryFlag(user.country)} {countryName(user.country) || '—'}
                  </td>
                  <td>
                    <StatusPill status={user.seller_status} />
                  </td>
                  <td className="text-ink-300">{user.total_sales}</td>
                  <td className="text-gold-400">{user.rating_avg.toFixed(1)}</td>
                  <td className="text-ink-400">
                    {new Date(user.created_at).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-4 flex items-center gap-2 text-xs text-ink-500">
        <Users className="h-3.5 w-3.5" />
        Emails and passwords are never visible in the dashboard — contact users through support.
      </p>
    </div>
  );
}
