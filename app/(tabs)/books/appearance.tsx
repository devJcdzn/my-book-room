import { Redirect } from 'expo-router';

export default function AppearanceLink() {
  return <Redirect href={{ pathname: '/books', params: { editAppearance: '1' } }} />;
}
