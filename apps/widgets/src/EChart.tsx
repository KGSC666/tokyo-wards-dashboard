import type { WardId } from '@twf/ward-data';
import { BarChart, LineChart } from 'echarts/charts';
import { GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from 'echarts/components';
import { type EChartsCoreOption, type EChartsType, init, use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { useEffect, useRef } from 'react';

// 使う部品だけを登録して、ECharts 全体をバンドルしないようにする（tree shaking）
use([LineChart, BarChart, GridComponent, TooltipComponent, LegendComponent, MarkLineComponent, CanvasRenderer]);

interface Props {
    option: EChartsCoreOption;
    onSelectWard?: (ward: WardId) => void;
}

export function EChart({ option, onSelectWard }: Props) {
    const el = useRef<HTMLDivElement>(null);
    const chart = useRef<EChartsType | null>(null);
    // 最新のコールバックを ref に置き、イベント登録をやり直さずに済むようにする
    const onSelect = useRef(onSelectWard);
    onSelect.current = onSelectWard;

    useEffect(() => {
        if (!el.current) return;
        const instance = init(el.current, undefined, { renderer: 'canvas' });
        chart.current = instance;

        instance.on('click', (params) => {
            const ward = (params.data as { wardId?: WardId } | undefined)?.wardId;
            if (ward) onSelect.current?.(ward);
        });

        // iframe の大きさはダッシュボード側で変わるので、要素のサイズ変化に追従する
        const ro = new ResizeObserver(() => instance.resize());
        ro.observe(el.current);
        return () => {
            ro.disconnect();
            instance.dispose();
            chart.current = null;
        };
    }, []);

    useEffect(() => {
        // notMerge: 系列の数が変わる（区の選択あり／なし）ので前の設定を引き継がない
        chart.current?.setOption(option, { notMerge: true });
    }, [option]);

    return <div ref={el} style={{ width: '100%', height: '100%' }} />;
}
