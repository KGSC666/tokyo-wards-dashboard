import { Anchor, Box, Container, Group, SegmentedControl, Select, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { isWardId, LATEST_YEAR, SOURCE, WARD_AREA_TOTAL, WARDS, type WardId, YEARS } from '@twf/ward-data';
import { CHART_KINDS, type Filter } from '@twf/widget-contract';
import { useCallback, useState } from 'react';
import { MessageLog } from './MessageLog';
import { COLORS } from './theme';
import { WidgetCard } from './WidgetCard';

const YEAR_OPTIONS = YEARS.map(String);
const WARD_OPTIONS = WARDS.map((w) => ({ value: w.id, label: w.name }));

export function App() {
    const [filter, setFilter] = useState<Filter>({ year: LATEST_YEAR, ward: null });

    // どのカードで区をクリックしても、ここで1か所だけ状態を変え、全カードに配り直す
    const selectWard = useCallback((ward: WardId) => {
        setFilter((f) => ({ ...f, ward: f.ward === ward ? null : ward }));
    }, []);

    const [total] = WARD_AREA_TOTAL[filter.year];
    // スマートフォン幅では年の切り替えを横幅いっぱいに広げ、文字を小さくする
    const narrow = useMediaQuery('(max-width: 36em)');

    return (
        // ページの背景色。body の色（--mantine-color-body）は変えず、モーダルやドロップダウンは白のままにする
        <Box bg={COLORS.paper} mih="100vh">
            <Container size="lg" py={{ base: 'md', sm: 'xl' }}>
                <Group
                    justify="space-between"
                    align="flex-end"
                    pb="md"
                    style={{ borderBottom: '2px solid var(--mantine-color-dark-7)' }}
                >
                    <Box>
                        <Text size="xs" c="dimmed" mb={4}>
                            住民基本台帳・各年1月1日現在
                        </Text>
                        <Title order={1} fz={{ base: 22, sm: 30 }}>
                            東京23区 人口ダッシュボード
                        </Title>
                    </Box>
                    <Group gap={6} align="baseline" wrap="nowrap">
                        <Text size="xs" c="dimmed">
                            {filter.year}年 区部人口
                        </Text>
                        <Text fz={{ base: 22, sm: 30 }} fw={700} style={{ fontVariantNumeric: 'tabular-nums' }}>
                            {total.toLocaleString('ja-JP')}
                        </Text>
                        <Text size="xs" c="dimmed">
                            人
                        </Text>
                    </Group>
                </Group>

                <Group py="md" gap="md" align="center">
                    <SegmentedControl
                        aria-label="年"
                        data={YEAR_OPTIONS}
                        value={String(filter.year)}
                        onChange={(v) => setFilter((f) => ({ ...f, year: Number(v) as Filter['year'] }))}
                        color="dark"
                        size={narrow ? 'xs' : 'sm'}
                        fullWidth={narrow}
                        w={narrow ? '100%' : undefined}
                    />
                    <Select
                        aria-label="区"
                        placeholder="区部全体"
                        data={WARD_OPTIONS}
                        value={filter.ward}
                        onChange={(v) => setFilter((f) => ({ ...f, ward: isWardId(v) ? v : null }))}
                        searchable
                        clearable
                        selectFirstOptionOnChange
                        nothingFoundMessage="該当する区がありません"
                        w={180}
                    />
                    <Text size="xs" c="dimmed" ml={{ base: 0, md: 'auto' }}>
                        棒グラフの区をクリックすると、すべてのグラフでその区を選択します
                    </Text>
                </Group>

                <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
                    {CHART_KINDS.map((kind) => (
                        <WidgetCard key={kind} kind={kind} filter={filter} onSelectWard={selectWard} />
                    ))}
                </SimpleGrid>

                <MessageLog />

                <Stack gap={0} mt="xl">
                    <Text size="xs" c="dimmed">
                        出典：
                        <Anchor href={SOURCE.url} size="xs">
                            {SOURCE.title}
                        </Anchor>
                        （{SOURCE.license}）をもとに作成。{SOURCE.note}。
                    </Text>
                    <Text size="xs" c="dimmed">
                        各グラフは別のページとして iframe で読み込まれ、自作ライブラリ frame-bridge
                        を通じて親ページと通信しています。
                    </Text>
                </Stack>
            </Container>
        </Box>
    );
}
