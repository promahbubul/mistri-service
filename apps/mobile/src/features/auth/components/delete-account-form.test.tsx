import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { DeleteAccountForm } from './delete-account-form';

const mockMutate = jest.fn();
jest.mock('../hooks', () => ({
  useDeleteAccount: () => ({ mutate: mockMutate, isPending: false }),
}));

describe('DeleteAccountForm', () => {
  it('asks for the password before deleting', async () => {
    await render(<DeleteAccountForm />);
    await fireEvent.press(screen.getByText('অ্যাকাউন্ট মুছে ফেলুন'));

    expect(await screen.findByText('পাসওয়ার্ড দিন')).toBeTruthy();
    expect(mockMutate).not.toHaveBeenCalled();
  });

  it('sends the password', async () => {
    await render(<DeleteAccountForm />);
    await fireEvent.changeText(screen.getByLabelText('নিশ্চিত করতে পাসওয়ার্ড দিন'), 'secret-1');
    await fireEvent.press(screen.getByText('অ্যাকাউন্ট মুছে ফেলুন'));

    await waitFor(() =>
      expect(mockMutate).toHaveBeenCalledWith({ password: 'secret-1' }, expect.any(Object)),
    );
  });
});
