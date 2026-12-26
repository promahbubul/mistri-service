import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { isJustRegistered, markJustRegistered } from '../just-registered';

import { WelcomeChoice } from './welcome-choice';

jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));

describe('WelcomeChoice', () => {
  beforeEach(() => markJustRegistered());

  it('opens the worker application and asks only once', async () => {
    await render(<WelcomeChoice />);
    await fireEvent.press(screen.getByText('মিস্ত্রী হিসেবে কাজ করবো'));

    expect(router.replace).toHaveBeenCalledWith('/worker-apply');
    expect(isJustRegistered()).toBe(false);
  });

  it('goes home to book a worker', async () => {
    await render(<WelcomeChoice />);
    await fireEvent.press(screen.getByText('মিস্ত্রী বুক করবো'));

    expect(router.replace).toHaveBeenCalledWith('/home');
  });
});
