import * as ImagePicker from 'expo-image-picker';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Linking, Platform } from 'react-native';

import { PermissionPrompt } from '@/components/ui/permission-prompt';
import { images } from '@/theme/images';

type CameraPrompt = 'ask' | 'blocked';

const TEXT: Record<CameraPrompt, { title: string; body: string; confirm: string }> = {
  ask: {
    title: 'ক্যামেরার অনুমতি দিন',
    body: 'কাজের আগে-পরের ছবি আর NID-এর ছবি তুলতে ক্যামেরা লাগবে। ছবি শুধু এই কাজের জন্যই ব্যবহার হয়।',
    confirm: 'অনুমতি দিন',
  },
  blocked: {
    title: 'ক্যামেরার অনুমতি বন্ধ আছে',
    body: 'ছবি তুলতে ফোনের Settings-এ গিয়ে মিস্ত্রী ২৪/৭-কে ক্যামেরার অনুমতি দিন। চাইলে গ্যালারি থেকেও ছবি দিতে পারেন।',
    confirm: 'Settings খুলুন',
  },
};

interface PermissionContextValue {
  /**
   * true when the camera may be used. Explains first when the phone has not asked yet, or
   * points to Settings when the user turned it off for good.
   */
  ensureCamera: () => Promise<boolean>;
}

const PermissionContext = createContext<PermissionContextValue | null>(null);

export function PermissionProvider({ children }: { children: ReactNode }) {
  const [prompt, setPrompt] = useState<CameraPrompt | null>(null);
  const answer = useRef<((confirmed: boolean) => void) | null>(null);

  const ask = useCallback(
    (kind: CameraPrompt) =>
      new Promise<boolean>((resolve) => {
        answer.current = resolve;
        setPrompt(kind);
      }),
    [],
  );

  const close = (confirmed: boolean) => {
    setPrompt(null);
    answer.current?.(confirmed);
    answer.current = null;
  };

  const ensureCamera = useCallback(async () => {
    // The browser asks by itself and has no Settings screen to send people to.
    if (Platform.OS === 'web') return true;
    const current = await ImagePicker.getCameraPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) {
      if (await ask('blocked')) await Linking.openSettings();
      return false;
    }
    if (!(await ask('ask'))) return false;
    return (await ImagePicker.requestCameraPermissionsAsync()).granted;
  }, [ask]);

  const value = useMemo(() => ({ ensureCamera }), [ensureCamera]);
  const text = TEXT[prompt ?? 'ask'];

  return (
    <PermissionContext.Provider value={value}>
      {children}
      <PermissionPrompt
        visible={prompt !== null}
        image={images.system.permissionCamera}
        title={text.title}
        body={text.body}
        confirmLabel={text.confirm}
        onConfirm={() => close(true)}
        onCancel={() => close(false)}
      />
    </PermissionContext.Provider>
  );
}

export function usePermissions(): PermissionContextValue {
  const value = useContext(PermissionContext);
  if (!value) throw new Error('usePermissions must be used inside PermissionProvider');
  return value;
}
