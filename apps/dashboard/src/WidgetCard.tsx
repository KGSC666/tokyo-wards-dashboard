import {
    Alert,
    Box,
    Button,
    Card,
    Center,
    ColorSwatch,
    Group,
    LoadingOverlay,
    Modal,
    Stack,
    Text,
    Tooltip,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { type WardId, wardName } from '@twf/ward-data';
import type { ChartKind, Filter } from '@twf/widget-contract';
import { useRef, useState } from 'react';
import { COLORS } from './theme';
import { useWidget, widgetUrl } from './useWidget';

interface Props {
    kind: ChartKind;
    filter: Filter;
    onSelectWard: (ward: WardId) => void;
}

export function WidgetCard({ kind, filter, onSelectWard }: Props) {
    const iframe = useRef<HTMLIFrameElement>(null);
    const { connection, status, meta, exportCsv, reload } = useWidget(kind, iframe, filter, onSelectWard);
    const [actionError, setActionError] = useState<string | null>(null);

    const loading = connection === 'connecting' || status.state === 'loading';
    const failed = connection === 'failed' || status.state === 'error';
    const indicator = failed
        ? { color: COLORS.accent, label: '接続できません' }
        : loading
          ? { color: COLORS.warn, label: '読み込み中' }
          : { color: COLORS.ok, label: '接続済み' };

    const standaloneHref = widgetUrl(kind, {
        year: String(filter.year),
        ...(filter.ward && { ward: filter.ward }),
    });

    // CSV はすぐにダウンロードせず、確認ダイアログを挟む
    const [confirmOpened, confirm] = useDisclosure(false);
    const [exporting, setExporting] = useState(false);

    const openConfirm = () => {
        setActionError(null);
        confirm.open();
    };

    const onExport = async () => {
        setActionError(null);
        setExporting(true);
        try {
            await exportCsv();
            confirm.close();
        } catch (e) {
            // 失敗したときはダイアログを閉じずに理由を表示する
            setActionError(e instanceof Error ? e.message : String(e));
        } finally {
            setExporting(false);
        }
    };

    return (
        <Card withBorder padding={0} aria-busy={loading}>
            <Group justify="space-between" align="flex-start" gap="sm" px="md" pt="md" pb="xs">
                {/* 幅が足りないときはボタンが下の行に回り込む */}
                <Stack gap={4} miw={0} style={{ flex: '1 1 220px' }}>
                    <Text fw={700} size="sm">
                        {meta?.title ?? '読み込み中…'}
                    </Text>
                    <Text size="xs" c="dimmed">
                        {meta?.description ?? ' '}
                    </Text>
                </Stack>
                <Group gap={6} wrap="nowrap">
                    <Tooltip label={indicator.label}>
                        <ColorSwatch color={indicator.color} size={8} withShadow={false} />
                    </Tooltip>
                    {/* ウィジェットが「対応している」と宣言した操作だけボタンを出す */}
                    {meta?.actions.includes('exportCsv') && (
                        <Button
                            size="compact-xs"
                            variant="default"
                            onClick={openConfirm}
                            disabled={connection !== 'connected'}
                        >
                            CSV
                        </Button>
                    )}
                    <Tooltip label="iframe を再読み込みして接続し直す">
                        <Button size="compact-xs" variant="default" onClick={reload}>
                            再読込
                        </Button>
                    </Tooltip>
                    <Button
                        component="a"
                        href={standaloneHref}
                        target="_blank"
                        rel="noreferrer"
                        size="compact-xs"
                        variant="default"
                    >
                        単体で開く
                    </Button>
                </Group>
            </Group>

            <Box pos="relative" h={{ base: 340, sm: 380 }}>
                <iframe
                    ref={iframe}
                    title={meta?.title ?? kind}
                    loading="lazy"
                    style={{ display: 'block', width: '100%', height: '100%', border: 0 }}
                />
                <LoadingOverlay visible={loading && !failed} loaderProps={{ size: 'sm', color: 'gray' }} />
                {failed && (
                    <Center pos="absolute" inset={0} bg="rgba(255, 255, 255, 0.9)">
                        <Stack align="center" gap="sm">
                            <Text size="sm" c={COLORS.accent}>
                                {status.state === 'error' ? status.message : 'グラフに接続できませんでした'}
                            </Text>
                            <Button size="xs" variant="default" onClick={reload}>
                                もう一度試す
                            </Button>
                        </Stack>
                    </Center>
                )}
            </Box>

            <Modal opened={confirmOpened} onClose={confirm.close} title="CSV をダウンロード" centered size="sm">
                <Stack gap="md">
                    <Text size="sm">「{meta?.title}」のデータを CSV ファイルでダウンロードします。</Text>
                    <Text size="xs" c="dimmed">
                        対象：{filter.year}年 ／ {filter.ward ? wardName(filter.ward) : '区部全体'}
                    </Text>
                    {actionError && (
                        <Alert color="red" variant="light" py="xs">
                            <Text size="xs">CSV を取得できませんでした：{actionError}</Text>
                        </Alert>
                    )}
                    <Group justify="flex-end" gap="xs">
                        <Button variant="default" size="xs" onClick={confirm.close} disabled={exporting}>
                            キャンセル
                        </Button>
                        <Button size="xs" onClick={onExport} loading={exporting}>
                            ダウンロード
                        </Button>
                    </Group>
                </Stack>
            </Modal>
        </Card>
    );
}
