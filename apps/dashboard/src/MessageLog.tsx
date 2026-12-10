import { Accordion, Badge, Button, Group, ScrollArea, Table, Text } from '@mantine/core';
import { clearLog, type LogEntry, useLog } from './log';
import { COLORS } from './theme';

const DIRECTION_COLOR: Record<LogEntry['direction'], string> = {
    '→': COLORS.base,
    '←': COLORS.accent,
    '•': COLORS.ok,
};

/** 親ページとグラフの間でやり取りしたメッセージの一覧（デバッグ・説明用） */
export function MessageLog() {
    const entries = useLog();

    return (
        <Accordion
            variant="contained"
            mt="xl"
            chevronPosition="left"
            styles={{ item: { backgroundColor: 'var(--mantine-color-white)' } }}
        >
            <Accordion.Item value="log">
                <Accordion.Control>
                    <Group gap="xs">
                        <Text size="sm" fw={700}>
                            通信ログ
                        </Text>
                        <Badge size="sm" variant="light" color="gray">
                            {entries.length}
                        </Badge>
                    </Group>
                </Accordion.Control>
                <Accordion.Panel>
                    <Group justify="space-between" mb="xs">
                        <Text size="xs" c="dimmed">
                            → 親からグラフへ　← グラフから親へ　• 接続イベント
                        </Text>
                        <Button size="compact-xs" variant="subtle" onClick={clearLog}>
                            クリア
                        </Button>
                    </Group>
                    <ScrollArea.Autosize mah={280}>
                        <Table fz={11} ff="monospace" verticalSpacing={3} horizontalSpacing="xs" layout="fixed">
                            <Table.Tbody>
                                {entries.map((e) => (
                                    <Table.Tr key={e.id}>
                                        <Table.Td w={72} c="dimmed">
                                            {e.time}
                                        </Table.Td>
                                        <Table.Td w={80} c="dimmed">
                                            {e.card}
                                        </Table.Td>
                                        <Table.Td w={20} c={DIRECTION_COLOR[e.direction]}>
                                            {e.direction}
                                        </Table.Td>
                                        <Table.Td w={140}>{e.label}</Table.Td>
                                        <Table.Td c="dimmed">
                                            <Text inherit truncate>
                                                {e.detail}
                                            </Text>
                                        </Table.Td>
                                    </Table.Tr>
                                ))}
                            </Table.Tbody>
                        </Table>
                    </ScrollArea.Autosize>
                </Accordion.Panel>
            </Accordion.Item>
        </Accordion>
    );
}
