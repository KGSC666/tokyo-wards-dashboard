import { isWardId, isYear, LATEST_YEAR, SOURCE, type WardId } from '@twf/ward-data';
import type { ChartKind, Filter } from '@twf/widget-contract';
import { useEffect, useMemo, useState } from 'react';
import { bridge } from './bridge';
import { buildChart } from './charts';
import { EChart } from './EChart';

/** 単体で開いたときは URL の ?year=&ward= を初期値にする */
function initialFilter(): Filter {
    const q = new URLSearchParams(window.location.search);
    const year = Number(q.get('year'));
    const ward = q.get('ward');
    return { year: isYear(year) ? year : LATEST_YEAR, ward: isWardId(ward) ? ward : null };
}

export function App({ kind }: { kind: ChartKind }) {
    const [filter, setFilter] = useState<Filter>(initialFilter);
    const [connection, setConnection] = useState<'standalone' | 'connecting' | 'connected' | 'failed'>(
        bridge.embedded ? 'connecting' : 'standalone',
    );

    const spec = useMemo(() => buildChart(kind, filter), [kind, filter]);

    // 親ページとの接続。接続前に emit した status はキューに入り、接続後に届く
    useEffect(() => {
        bridge.emit('status', { state: 'loading' });
        const off = bridge.on('filter', setFilter);
        bridge
            .connect()
            .then((embedded) => setConnection(embedded ? 'connected' : 'standalone'))
            .catch(() => setConnection('failed'));
        return off;
    }, []);

    // 表示内容が変わるたびに、タイトルと対応操作を親へ伝える
    useEffect(() => {
        bridge.emit('meta', spec.meta);
        bridge.emit('status', { state: 'ready' });
    }, [spec.meta]);

    // CSV の書き出しは親から呼ばれる。最新の spec を使うよう、spec が変わるたびに登録し直す
    useEffect(() => bridge.handle('exportCsv', () => spec.csv()), [spec]);

    const selectWard = (ward: WardId) => {
        if (connection === 'connected') {
            // 選択は親が管理する。親が全カードに filter を配り直し、その結果としてこのカードも更新される
            bridge.emit('selectWard', { ward });
        } else {
            setFilter((f) => ({ ...f, ward: f.ward === ward ? null : ward }));
        }
    };

    return (
        <div className="widget">
            {connection !== 'connected' && (
                <header className="standalone-header">
                    <h1>{spec.meta.title}</h1>
                    <p>{spec.meta.description}</p>
                    {connection === 'failed' && (
                        <p className="warn">親ページと接続できなかったため、単体で表示しています</p>
                    )}
                </header>
            )}
            <main className="chart">
                {spec.emptyMessage ? (
                    <p className="empty">{spec.emptyMessage}</p>
                ) : (
                    <EChart option={spec.option} onSelectWard={selectWard} />
                )}
            </main>
            {connection !== 'connected' && (
                <footer className="standalone-footer">
                    出典：<a href={SOURCE.url}>{SOURCE.title}</a>（{SOURCE.license}）
                </footer>
            )}
        </div>
    );
}
